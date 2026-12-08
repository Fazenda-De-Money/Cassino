package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ScenarioSummary struct {
	Profile          string    `json:"profile"`
	Scenario         string    `json:"scenario"`
	Concurrency      int       `json:"concurrency"`
	TotalOpsPerRep   int       `json:"total_ops_per_rep"`
	Repetitions      int       `json:"repetitions"`
	WarmupOps        int       `json:"warmup_ops"`
	P50MsMedian      float64   `json:"p50_ms_median"`
	P95MsMedian      float64   `json:"p95_ms_median"`
	P99MsMedian      float64   `json:"p99_ms_median"`
	ThroughputMedian float64   `json:"throughput_ops_s_median"`
	ThroughputMean   float64   `json:"throughput_ops_s_mean"`
	AvgTxMsMedian    float64   `json:"avg_tx_ms_median"`
	CPUUserMsMedian  float64   `json:"go_cpu_user_ms_median"`
	CPUSysMsMedian   float64   `json:"go_cpu_sys_ms_median"`
	HeapAllocMB      float64   `json:"go_heap_alloc_mb"`
	ProcessRSSMB     float64   `json:"go_rss_mb"`
	PeakLocks        int64     `json:"pg_peak_locks"`
	PeakWaitLocks    int64     `json:"pg_peak_waiting_locks"`
	DeadlocksDelta   int64     `json:"pg_deadlocks_delta"`
	PoolAcquireDelta int64     `json:"pgxpool_acquire_delta"`
	PoolEmptyDelta   int64     `json:"pgxpool_empty_acquire_delta"`
	PoolAvgAcquireUs float64   `json:"pgxpool_avg_acquire_us"`
	RepThroughputs   []float64 `json:"rep_throughputs_ops_s"`
}

type StageBreakdown struct {
	VerifierP50Ns          float64 `json:"verifier_p50_ns"`
	IsRevokedP50Us         float64 `json:"is_revoked_p50_us"`
	IsRevokedP95Us         float64 `json:"is_revoked_p95_us"`
	SetTxContextP50Us      float64 `json:"set_tx_context_p50_us"`
	GetWalletForActorP50Us float64 `json:"get_wallet_for_actor_p50_us"`
	TransferDirectP50Ms    float64 `json:"transfer_direct_p50_ms"`
}

type Report struct {
	TimestampUTC   string                          `json:"timestamp_utc"`
	GoVersion      string                          `json:"go_version"`
	NumCPU         int                             `json:"num_cpu"`
	PostgresVer    string                          `json:"postgres_version"`
	SyncCommit     string                          `json:"synchronous_commit"`
	MaxConns       int32                           `json:"pool_max_conns"`
	Stages         StageBreakdown                  `json:"stage_breakdown"`
	Scenarios      []ScenarioSummary               `json:"scenarios"`
	ExplainPlans   map[string]testutil.ExplainPair `json:"explain_analyze"`
	Reconciliation ledger.ReconciliationReport     `json:"reconciliation"`
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func main() {
	outPath := flag.String("out", ".runtime-nextgen/benchmarks/07a-report.json", "output JSON report path")
	flag.Parse()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	const maxConns int32 = 64
	env, err := testutil.StartHardenedEnv(ctx, maxConns)
	if err != nil {
		panic(err)
	}
	defer env.Close()
	tel, err := telemetry.New("core-zero-07a-bench", env.RuntimePool)
	if err != nil {
		panic(err)
	}
	defer func() { _ = tel.Shutdown(context.Background()) }()

	hardSvc, baseSvc := ledger.NewService(env.RuntimePool, nil, tel), ledger.NewService(env.Pool, nil, tel)
	if err := hardSvc.SeedSystemAccounts(ctx); err != nil {
		panic(err)
	}
	secret, clientKey, adminKey := randomHex(32), randomHex(16), randomHex(16)
	revStore := auth.NewPGRevocationStore(env.RuntimePool)
	owners, wallets, sErr := testutil.SeedBenchmarkDataset(ctx, env.Pool, hardSvc, revStore, 64)
	mustOK(sErr)

	now, tokens := time.Now().UTC(), make([]string, 64)
	for i, owner := range owners {
		tok, err := auth.SignHS256(secret, auth.Claims{
			Issuer: auth.DefaultIssuer, Subject: owner, Audience: auth.AudienceFinancialCore,
			Role: auth.RolePlayer, TokenID: fmt.Sprintf("bench-jti-%d-%s", i, randomHex(4)),
			Scopes: auth.DefaultScopesForRole(auth.RolePlayer), IssuedAt: now.Unix(), ExpiresAt: now.Add(30 * time.Minute).Unix(),
		})
		if err != nil {
			panic(err)
		}
		tokens[i] = tok
	}

	ql := slog.New(slog.NewTextHandler(io.Discard, nil))
	tsAPI := httptest.NewServer(api.NewServer(baseSvc, env.Pool, nil, tel, ql, api.AuthConfig{ClientAPIKey: clientKey, AdminAPIKey: adminKey}).Handler())
	defer tsAPI.Close()
	tsJWT := httptest.NewServer(api.NewServer(baseSvc, env.Pool, nil, tel, ql, api.AuthConfig{AdminAPIKey: adminKey, TokenSecret: secret, TokenIssuer: auth.DefaultIssuer, TokenAudience: auth.AudienceFinancialCore}).Handler())
	defer tsJWT.Close()
	tsHard := httptest.NewServer(api.NewServer(hardSvc, env.RuntimePool, nil, tel, ql, api.AuthConfig{AdminAPIKey: adminKey, TokenSecret: secret, TokenIssuer: auth.DefaultIssuer, TokenAudience: auth.AudienceFinancialCore, RequireJTI: true, EnforceScopes: true, RevocationStore: revStore}).Handler())
	defer tsHard.Close()

	httpClient := &http.Client{Transport: &http.Transport{MaxIdleConns: 128, MaxIdleConnsPerHost: 128, IdleConnTimeout: 30 * time.Second}}
	stages := measureStages(ctx, env.RuntimePool, hardSvc, revStore, secret, tokens[0], owners[0], wallets[0], wallets[1])
	explains := testutil.CollectExplainPlans(ctx, env.Pool, env.RuntimePool, owners[0], wallets[0])

	profiles := []struct {
		name, url, key string
		pool           *pgxpool.Pool
		useJWT         bool
	}{
		{"baseline_api_key", tsAPI.URL, clientKey, env.Pool, false},
		{"baseline_player_jwt", tsJWT.URL, "", env.Pool, true},
		{"hardened_player_jwt", tsHard.URL, "", env.RuntimePool, true},
	}

	var seq atomic.Int64
	var summaries []ScenarioSummary
	for _, p := range profiles {
		mkTx := func(pairMod int, tag string) opFunc {
			return func(int) error {
				n := seq.Add(1)
				pair := int(n%int64(pairMod)) * 2
				hk, hv := "Authorization", "Bearer "+tokens[pair]
				if !p.useJWT {
					hk, hv = "X-API-Key", p.key
				}
				return httpReq(httpClient, http.MethodPost, p.url+"/v1/transfers", hk, hv, fmt.Sprintf("%s-%s-%d", p.name, tag, n),
					map[string]any{"from_wallet_id": wallets[pair], "to_wallet_id": wallets[pair+1], "amount": 1, "currency": domain.DefaultCurrency, "reference_id": fmt.Sprintf("%s-%d", tag, n)}, http.StatusCreated)
			}
		}
		readOp := func(idx int) error {
			wi := idx % len(wallets)
			hk, hv := "Authorization", "Bearer "+tokens[wi]
			if !p.useJWT {
				hk, hv = "X-API-Key", p.key
			}
			return httpReq(httpClient, http.MethodGet, p.url+"/v1/wallets/"+wallets[wi].String(), hk, hv, "", nil, http.StatusOK)
		}
		summaries = append(summaries,
			runRepeatedScenario(ctx, p.name, "seq_c1", 1, 200, 30, 3, p.pool, mkTx(16, "s1")),
			runRepeatedScenario(ctx, p.name, "multi_c8", 8, 320, 40, 3, p.pool, mkTx(16, "m8")),
			runRepeatedScenario(ctx, p.name, "hot_c16", 16, 200, 20, 3, p.pool, mkTx(1, "h16")),
			runRepeatedScenario(ctx, p.name, "reads_c8", 8, 320, 40, 3, p.pool, readOp),
		)
	}

	rep, err := hardSvc.RunReconciliation(ctx, ledger.Actor{Type: auth.RoleReconciler, ID: "hardenedbench"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		panic(fmt.Sprintf("reconciliation failed: %+v err=%v", rep, err))
	}
	var pgVer, syncCommit string
	_ = env.Pool.QueryRow(ctx, "SELECT version()").Scan(&pgVer)
	_ = env.Pool.QueryRow(ctx, "SHOW synchronous_commit").Scan(&syncCommit)
	raw, _ := json.MarshalIndent(Report{
		TimestampUTC: time.Now().UTC().Format(time.RFC3339), GoVersion: runtime.Version(), NumCPU: runtime.NumCPU(),
		PostgresVer: pgVer, SyncCommit: syncCommit, MaxConns: maxConns, Stages: stages, Scenarios: summaries, ExplainPlans: explains, Reconciliation: rep,
	}, "", "  ")
	dir := filepath.Dir(*outPath)
	mustOK(os.MkdirAll(dir, 0o750))
	root, err := os.OpenRoot(dir)
	mustOK(err)
	defer func() { _ = root.Close() }()
	mustOK(root.WriteFile(filepath.Base(*outPath), raw, 0o600))
	fmt.Printf("07A report saved: %s (recon=%s)\n", *outPath, rep.Status)
}

func mustOK(err error) {
	if err != nil {
		panic(err)
	}
}

type opFunc func(idx int) error

func runRepeatedScenario(ctx context.Context, profile, name string, conc, ops, warm, reps int, pool *pgxpool.Pool, op opFunc) ScenarioSummary {
	for i := 0; i < warm; i++ {
		mustOK(op(i))
	}
	p50s, p95s, p99s, tps, avgs, cpuU, cpuS := make([]float64, reps), make([]float64, reps), make([]float64, reps), make([]float64, reps), make([]float64, reps), make([]float64, reps), make([]float64, reps)
	var pkL, pkW, dlD, acqD, empD int64
	var avgAcq float64
	for r := 0; r < reps; r++ {
		p50s[r], p95s[r], p99s[r], tps[r], avgs[r], cpuU[r], cpuS[r], pkL, pkW, dlD, acqD, empD, avgAcq = runSingleRep(ctx, conc, ops, pool, op)
	}
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	return ScenarioSummary{
		Profile: profile, Scenario: name, Concurrency: conc, TotalOpsPerRep: ops, Repetitions: reps, WarmupOps: warm,
		P50MsMedian: medianFloat(p50s), P95MsMedian: medianFloat(p95s), P99MsMedian: medianFloat(p99s),
		ThroughputMedian: medianFloat(tps), ThroughputMean: meanFloat(tps), AvgTxMsMedian: medianFloat(avgs),
		CPUUserMsMedian: medianFloat(cpuU), CPUSysMsMedian: medianFloat(cpuS),
		HeapAllocMB: float64(ms.HeapAlloc) / (1024 * 1024), ProcessRSSMB: readRSSMB(),
		PeakLocks: pkL, PeakWaitLocks: pkW, DeadlocksDelta: dlD, PoolAcquireDelta: acqD, PoolEmptyDelta: empD, PoolAvgAcquireUs: avgAcq, RepThroughputs: tps,
	}
}

func runSingleRep(ctx context.Context, conc, ops int, pool *pgxpool.Pool, op opFunc) (p50, p95, p99, tps, avgTx, cpuU, cpuS float64, pkLocks, pkWait, dlDelta, acqD, empD int64, acqUs float64) {
	jobs := make(chan int, ops)
	for i := 0; i < ops; i++ {
		jobs <- i
	}
	close(jobs)
	var pkL, pkW atomic.Int64
	sCtx, stopS := context.WithCancel(ctx)
	var sWG sync.WaitGroup
	sWG.Add(1)
	go func() {
		defer sWG.Done()
		for tk := time.NewTicker(15 * time.Millisecond); ; {
			select {
			case <-sCtx.Done():
				tk.Stop()
				return
			case <-tk.C:
				var tot, wait int64
				if pool.QueryRow(sCtx, "SELECT COUNT(*)::bigint, COUNT(*) FILTER (WHERE NOT granted)::bigint FROM pg_locks WHERE pid <> pg_backend_pid()").Scan(&tot, &wait) == nil {
					if tot > pkL.Load() {
						pkL.Store(tot)
					}
					if wait > pkW.Load() {
						pkW.Store(wait)
					}
				}
			}
		}
	}()
	var ru1, ru2 syscall.Rusage
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru1)
	st1, dl1, tStart := pool.Stat(), readDeadlocks(ctx, pool), time.Now()
	var mu sync.Mutex
	lats := make([]float64, 0, ops)
	var wg sync.WaitGroup
	for w := 0; w < conc; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			loc := make([]float64, 0, ops/conc+2)
			for idx := range jobs {
				t0 := time.Now()
				mustOK(op(idx))
				loc = append(loc, float64(time.Since(t0).Nanoseconds())/1e6)
			}
			mu.Lock()
			lats = append(lats, loc...)
			mu.Unlock()
		}()
	}
	wg.Wait()
	elapsed := time.Since(tStart)
	stopS()
	sWG.Wait()
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru2)
	st2, dl2 := pool.Stat(), readDeadlocks(ctx, pool)
	sort.Float64s(lats)
	acqD, empD = st2.AcquireCount()-st1.AcquireCount(), st2.EmptyAcquireCount()-st1.EmptyAcquireCount()
	if acqD > 0 {
		acqUs = float64((st2.AcquireDuration() - st1.AcquireDuration()).Microseconds()) / float64(acqD)
	}
	return lats[(len(lats)*50)/100], lats[(len(lats)*95)/100], lats[(len(lats)*99)/100], float64(ops) / elapsed.Seconds(), meanFloat(lats),
		tvMs(ru2.Utime) - tvMs(ru1.Utime), tvMs(ru2.Stime) - tvMs(ru1.Stime), pkL.Load(), pkW.Load(), dl2 - dl1, acqD, empD, acqUs
}

func httpReq(c *http.Client, method, u, hk, hv, idemKey string, payload any, want int) error {
	var body io.Reader
	if payload != nil {
		b, _ := json.Marshal(payload)
		body = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, u, body)
	req.Header.Set("Content-Type", "application/json")
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	req.Header.Set(hk, hv)
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != want {
		return fmt.Errorf("%s %s status=%d want=%d", method, u, resp.StatusCode, want)
	}
	return nil
}

func tvMs(tv syscall.Timeval) float64 { return float64(tv.Sec)*1000.0 + float64(tv.Usec)/1000.0 }
func medianFloat(v []float64) float64 {
	cp := append([]float64(nil), v...)
	sort.Float64s(cp)
	return cp[len(cp)/2]
}
func meanFloat(v []float64) float64 {
	var s float64
	for _, x := range v {
		s += x
	}
	return s / float64(len(v))
}
func readDeadlocks(ctx context.Context, p *pgxpool.Pool) int64 {
	var d int64
	_ = p.QueryRow(ctx, "SELECT COALESCE(deadlocks,0) FROM pg_stat_database WHERE datname = current_database()").Scan(&d)
	return d
}
func measureStages(ctx context.Context, rtPool *pgxpool.Pool, svc *ledger.Service, revStore *auth.PGRevocationStore, secret, tok, owner string, wFrom, wTo uuid.UUID) StageBreakdown {
	verifier := auth.NewVerifier(secret, auth.DefaultIssuer, auth.AudienceFinancialCore)
	verifier.SetRequireJTI(true)
	verNs, revUs, ctxUs, getUs, txMs := make([]float64, 400), make([]float64, 150), make([]float64, 150), make([]float64, 150), make([]float64, 80)
	for i := range verNs {
		t0 := time.Now()
		_, _ = verifier.Verify(tok)
		verNs[i] = float64(time.Since(t0).Nanoseconds())
	}
	for i := range revUs {
		t0 := time.Now()
		_, _ = revStore.IsRevoked(ctx, fmt.Sprintf("active-jti-%d", i))
		revUs[i] = float64(time.Since(t0).Microseconds())
	}
	for i := range ctxUs {
		tx, _ := rtPool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
		t0 := time.Now()
		_, _ = tx.Exec(ctx, "SELECT fc_sec.set_tx_context($1, $2)", auth.RolePlayer, owner)
		ctxUs[i] = float64(time.Since(t0).Microseconds())
		_ = tx.Rollback(ctx)
	}
	actor := ledger.Actor{Type: auth.RolePlayer, ID: owner}
	for i := range getUs {
		t0 := time.Now()
		_, _ = svc.GetWalletForActor(ctx, wFrom, actor)
		getUs[i] = float64(time.Since(t0).Microseconds())
	}
	for i := range txMs {
		t0 := time.Now()
		_, err := svc.Transfer(ctx, ledger.TransferRequest{FromWalletID: wFrom, ToWalletID: wTo, Amount: 1, Currency: domain.DefaultCurrency, ReferenceID: fmt.Sprintf("stg-%d", i), IdempotencyKey: fmt.Sprintf("stg-%d", i), Actor: actor})
		mustOK(err)
		txMs[i] = float64(time.Since(t0).Nanoseconds()) / 1e6
	}
	sort.Float64s(revUs)
	return StageBreakdown{VerifierP50Ns: medianFloat(verNs), IsRevokedP50Us: medianFloat(revUs), IsRevokedP95Us: revUs[(len(revUs)*95)/100], SetTxContextP50Us: medianFloat(ctxUs), GetWalletForActorP50Us: medianFloat(getUs), TransferDirectP50Ms: medianFloat(txMs)}
}

func readRSSMB() float64 {
	b, _ := os.ReadFile("/proc/self/status")
	for _, l := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(l, "VmRSS:") {
			if f := strings.Fields(l); len(f) >= 2 {
				kb, _ := strconv.ParseFloat(f[1], 64)
				return kb / 1024.0
			}
		}
	}
	return 0
}
