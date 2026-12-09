package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"runtime"
	"runtime/pprof"
	"sync"
	"sync/atomic"
	"time"

	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type pgWaitSample struct {
	WaitEventType string `json:"wait_event_type"`
	WaitEvent     string `json:"wait_event"`
	Count         int64  `json:"count"`
}

type pgLockSample struct {
	LockType string `json:"lock_type"`
	Mode     string `json:"mode"`
	Granted  bool   `json:"granted"`
	Count    int64  `json:"count"`
}

type tableStat struct {
	Table        string `json:"table"`
	LiveTuples   int64  `json:"live_tuples"`
	DeadTuples   int64  `json:"dead_tuples"`
	HeapFetches  int64  `json:"seq_scan"`
	IdxScan      int64  `json:"idx_scan"`
	HOTUpdates   int64  `json:"n_tup_hot_upd"`
	TotalUpdates int64  `json:"n_tup_upd"`
}

type profileSummary struct {
	EnvMode          string              `json:"env_mode"`
	HotDurationMs    float64             `json:"hot_1000_duration_ms"`
	HotThroughput    float64             `json:"hot_1000_ops_sec"`
	MultiDurationMs  float64             `json:"multi_1000_duration_ms"`
	MultiThroughput  float64             `json:"multi_1000_ops_sec"`
	HotWaitTop       []pgWaitSample      `json:"hot_pg_wait_events"`
	HotLockTop       []pgLockSample      `json:"hot_pg_locks"`
	TableStats       []tableStat         `json:"table_stats"`
	ExplainPlans     map[string][]string `json:"explain_analyze"`
	DuplicateIndexes []string            `json:"wallet_indexes"`
	TriggerCount     int                 `json:"ledger_entry_triggers"`
}

func main() {
	outDir := flag.String("out", ".runtime/profiles/baseline", "directory for pprof and diagnostic output")
	flag.Parse()

	if err := os.MkdirAll(*outDir, 0o750); err != nil {
		panic(err)
	}
	outRoot, err := os.OpenRoot(*outDir)
	if err != nil {
		panic(err)
	}
	defer func() { _ = outRoot.Close() }()

	runtime.SetMutexProfileFraction(1)
	runtime.SetBlockProfileRate(1)
	defer runtime.SetMutexProfileFraction(0)
	defer runtime.SetBlockProfileRate(0)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	env, err := testutil.StartEnv(ctx, 160)
	if err != nil {
		panic(err)
	}
	defer env.Close()

	tel, err := telemetry.New("core-zero-profile", env.Pool)
	if err != nil {
		panic(err)
	}
	defer func() { _ = tel.Shutdown(context.Background()) }()

	var cc *cache.Client
	if env.RedisAddr != "" {
		cc = cache.New(env.RedisAddr, 5*time.Minute)
		defer func() { _ = cc.Close() }()
	}

	svc := ledger.NewService(env.Pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		panic(err)
	}

	cpuFile, err := outRoot.Create("cpu.pprof")
	if err != nil {
		panic(err)
	}
	if err := pprof.StartCPUProfile(cpuFile); err != nil {
		panic(err)
	}

	hotDur, hotOps, waits, locks := runConcurrentProfiled(ctx, env.Pool, svc, "hot", 1000, 2, true)
	multiDur, multiOps, _, _ := runConcurrentProfiled(ctx, env.Pool, svc, "multi", 1000, 64, false)

	pprof.StopCPUProfile()
	_ = cpuFile.Close()

	writeProfile(outRoot, "heap.pprof", "heap")
	writeProfile(outRoot, "mutex.pprof", "mutex")
	writeProfile(outRoot, "block.pprof", "block")

	summary := profileSummary{
		EnvMode:          env.Mode,
		HotDurationMs:    hotDur,
		HotThroughput:    hotOps,
		MultiDurationMs:  multiDur,
		MultiThroughput:  multiOps,
		HotWaitTop:       waits,
		HotLockTop:       locks,
		TableStats:       collectTableStats(ctx, env.Pool),
		ExplainPlans:     collectExplainPlans(ctx, env.Pool, svc),
		DuplicateIndexes: collectWalletIndexes(ctx, env.Pool),
		TriggerCount:     countLedgerEntryTriggers(ctx, env.Pool),
	}

	b, err := json.MarshalIndent(summary, "", "  ")
	if err != nil {
		panic(err)
	}
	if err := outRoot.WriteFile("summary.json", b, 0o600); err != nil {
		panic(err)
	}
	fmt.Println(string(b))
}

func runConcurrentProfiled(ctx context.Context, pool *pgxpool.Pool, svc *ledger.Service, label string, nOps, nWallets int, hot bool) (float64, float64, []pgWaitSample, []pgLockSample) {
	wallets := make([]ledger.WalletDTO, nWallets)
	for i := 0; i < nWallets; i++ {
		wRes, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
			OwnerID:        fmt.Sprintf("prof-%s-%d-%s", label, i, uuid.NewString()[:8]),
			IdempotencyKey: fmt.Sprintf("prof-cw-%s-%d", label, i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		})
		if err != nil {
			panic(err)
		}
		if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
			WalletID:       wRes.Value.ID,
			Amount:         10_000_000,
			ReferenceID:    fmt.Sprintf("prof-gr-%s-%d", label, i),
			IdempotencyKey: fmt.Sprintf("prof-grk-%s-%d", label, i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		}); err != nil {
			panic(err)
		}
		wallets[i] = wRes.Value
	}

	waitCounts := map[string]int64{}
	lockCounts := map[string]int64{}
	var mu sync.Mutex
	var stopSample atomic.Bool
	var sampleWG sync.WaitGroup
	sampleWG.Add(1)
	go func() {
		defer sampleWG.Done()
		for !stopSample.Load() {
			rows, err := pool.Query(ctx, `
				SELECT COALESCE(wait_event_type,'CPU'), COALESCE(wait_event,'running'), COUNT(*)::bigint
				FROM pg_stat_activity
				WHERE pid <> pg_backend_pid() AND state = 'active'
				GROUP BY 1, 2
			`)
			if err == nil {
				for rows.Next() {
					var wt, we string
					var c int64
					if rows.Scan(&wt, &we, &c) == nil {
						mu.Lock()
						waitCounts[wt+"|"+we] += c
						mu.Unlock()
					}
				}
				rows.Close()
			}
			lrows, lerr := pool.Query(ctx, `
				SELECT locktype, mode, granted, COUNT(*)::bigint
				FROM pg_locks
				WHERE pid <> pg_backend_pid()
				GROUP BY 1, 2, 3
			`)
			if lerr == nil {
				for lrows.Next() {
					var lt, md string
					var gr bool
					var c int64
					if lrows.Scan(&lt, &md, &gr, &c) == nil {
						mu.Lock()
						lockCounts[fmt.Sprintf("%s|%s|%t", lt, md, gr)] += c
						mu.Unlock()
					}
				}
				lrows.Close()
			}
			time.Sleep(10 * time.Millisecond)
		}
	}()

	start := time.Now()
	var wg sync.WaitGroup
	for i := 0; i < nOps; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			from := wallets[idx%nWallets]
			to := wallets[(idx+1)%nWallets]
			if hot {
				from = wallets[0]
				to = wallets[1]
			}
			if _, err := svc.Transfer(ctx, ledger.TransferRequest{
				FromWalletID:   from.ID,
				ToWalletID:     to.ID,
				Amount:         1,
				ReferenceID:    fmt.Sprintf("prof-tr-%s-%d", label, idx),
				IdempotencyKey: fmt.Sprintf("prof-trk-%s-%d", label, idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			}); err != nil {
				panic(err)
			}
		}(i)
	}
	wg.Wait()
	elapsed := time.Since(start)
	stopSample.Store(true)
	sampleWG.Wait()

	waits := make([]pgWaitSample, 0, len(waitCounts))
	for k, v := range waitCounts {
		var wt, we string
		_, _ = fmt.Sscanf(k, "%s", &wt)
		parts := splitBar(k, 2)
		wt, we = parts[0], parts[1]
		waits = append(waits, pgWaitSample{WaitEventType: wt, WaitEvent: we, Count: v})
	}
	locks := make([]pgLockSample, 0, len(lockCounts))
	for k, v := range lockCounts {
		parts := splitBar(k, 3)
		locks = append(locks, pgLockSample{LockType: parts[0], Mode: parts[1], Granted: parts[2] == "true", Count: v})
	}
	durMs := float64(elapsed.Nanoseconds()) / 1e6
	return durMs, float64(nOps) / elapsed.Seconds(), waits, locks
}

func splitBar(s string, n int) []string {
	out := make([]string, n)
	cur := 0
	start := 0
	for i := 0; i < len(s) && cur < n-1; i++ {
		if s[i] == '|' {
			out[cur] = s[start:i]
			cur++
			start = i + 1
		}
	}
	out[cur] = s[start:]
	return out
}

func writeProfile(root *os.Root, fileName, name string) {
	f, err := root.Create(fileName)
	if err != nil {
		panic(err)
	}
	defer func() { _ = f.Close() }()
	if name == "heap" {
		runtime.GC()
	}
	if err := pprof.Lookup(name).WriteTo(f, 0); err != nil {
		panic(err)
	}
}

func collectTableStats(ctx context.Context, pool *pgxpool.Pool) []tableStat {
	rows, err := pool.Query(ctx, `
		SELECT relname, n_live_tup, n_dead_tup, seq_scan, COALESCE(idx_scan,0), n_tup_hot_upd, n_tup_upd
		FROM pg_stat_user_tables
		ORDER BY relname
	`)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []tableStat
	for rows.Next() {
		var t tableStat
		if rows.Scan(&t.Table, &t.LiveTuples, &t.DeadTuples, &t.HeapFetches, &t.IdxScan, &t.HOTUpdates, &t.TotalUpdates) == nil {
			out = append(out, t)
		}
	}
	return out
}

func collectWalletIndexes(ctx context.Context, pool *pgxpool.Pool) []string {
	rows, err := pool.Query(ctx, `SELECT indexname || ': ' || indexdef FROM pg_indexes WHERE tablename = 'wallets' ORDER BY indexname`)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		if rows.Scan(&s) == nil {
			out = append(out, s)
		}
	}
	return out
}

func countLedgerEntryTriggers(ctx context.Context, pool *pgxpool.Pool) int {
	var c int
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM pg_trigger WHERE tgrelid = 'ledger_entries'::regclass AND NOT tgisinternal`).Scan(&c)
	return c
}

func collectExplainPlans(ctx context.Context, pool *pgxpool.Pool, svc *ledger.Service) map[string][]string {
	w1, _ := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "explain-1", IdempotencyKey: "exp-1", Actor: ledger.Actor{Type: "service", ID: "bench-runner"}})
	w2, _ := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "explain-2", IdempotencyKey: "exp-2", Actor: ledger.Actor{Type: "service", ID: "bench-runner"}})
	_, _ = svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: w1.Value.ID, Amount: 1000, ReferenceID: "exp-gr", IdempotencyKey: "exp-grk", Actor: ledger.Actor{Type: "service", ID: "bench-runner"}})
	_, _ = svc.Transfer(ctx, ledger.TransferRequest{FromWalletID: w1.Value.ID, ToWalletID: w2.Value.ID, Amount: 10, ReferenceID: "exp-tr", IdempotencyKey: "exp-trk", Actor: ledger.Actor{Type: "service", ID: "bench-runner"}})

	queries := map[string]struct {
		sql  string
		args []any
	}{
		"lock_wallets": {
			`EXPLAIN (ANALYZE, BUFFERS) SELECT w.id, w.available_balance, a.account_type FROM wallets w JOIN accounts a ON a.id = w.account_id WHERE w.id = ANY($1::uuid[]) ORDER BY w.id ASC FOR NO KEY UPDATE OF w`,
			[]any{[]uuid.UUID{w1.Value.ID, w2.Value.ID}},
		},
		"list_entries": {
			`EXPLAIN (ANALYZE, BUFFERS) SELECT e.id, e.amount, t.transaction_type FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.wallet_id = $1 ORDER BY e.id DESC LIMIT 51`,
			[]any{w1.Value.ID},
		},
		"reconcile_snapshots": {
			`EXPLAIN (ANALYZE, BUFFERS) WITH entry_agg AS (SELECT e.account_id, COALESCE(SUM(CASE WHEN e.direction='DEBIT' THEN e.amount ELSE 0 END),0)::bigint AS debits, COALESCE(SUM(CASE WHEN e.direction='CREDIT' THEN e.amount ELSE 0 END),0)::bigint AS credits FROM ledger_entries e GROUP BY e.account_id) SELECT w.id, w.posted_balance, ea.credits - ea.debits FROM wallets w JOIN accounts a ON a.id = w.account_id LEFT JOIN entry_agg ea ON ea.account_id = w.account_id ORDER BY w.id ASC`,
			nil,
		},
	}

	out := make(map[string][]string, len(queries))
	for name, q := range queries {
		rows, err := pool.Query(ctx, q.sql, q.args...)
		if err != nil {
			out[name] = []string{"ERROR: " + err.Error()}
			continue
		}
		var lines []string
		for rows.Next() {
			var line string
			if rows.Scan(&line) == nil {
				lines = append(lines, line)
			}
		}
		rows.Close()
		out[name] = lines
	}
	_ = domain.DefaultCurrency
	return out
}
