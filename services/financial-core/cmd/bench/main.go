package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type HardwareInfo struct {
	OS          string `json:"os"`
	Arch        string `json:"arch"`
	GoVersion   string `json:"go_version"`
	NumCPU      int    `json:"num_cpu"`
	CPUModel    string `json:"cpu_model"`
	TotalRAMMB  int64  `json:"total_ram_mb"`
	PostgresVer string `json:"postgres_version"`
	SyncCommit  string `json:"synchronous_commit"`
	MaxConns    int32  `json:"pool_max_conns"`
	EnvMode     string `json:"env_mode"`
}

type ScenarioResult struct {
	Name             string  `json:"name"`
	TotalOps         int     `json:"total_ops"`
	Concurrency      int     `json:"concurrency"`
	DurationMs       float64 `json:"duration_ms"`
	ThroughputOpsSec float64 `json:"throughput_ops_sec"`
	SuccessCount     int64   `json:"success_count"`
	BusinessErrCount int64   `json:"business_err_count"`
	UnexpectedErrs   int64   `json:"unexpected_errs"`
	ErrorRatePct     float64 `json:"error_rate_pct"`
	SuccessP50Ms     float64 `json:"success_p50_ms"`
	SuccessP95Ms     float64 `json:"success_p95_ms"`
	SuccessP99Ms     float64 `json:"success_p99_ms"`
	ErrorP95Ms       float64 `json:"error_p95_ms"`
	GoCPUUserMs      float64 `json:"go_cpu_user_ms"`
	GoCPUSysMs       float64 `json:"go_cpu_sys_ms"`
	HostCPUBusyPct   float64 `json:"host_cpu_busy_pct"`
	GoHeapAllocMB    float64 `json:"go_heap_alloc_mb"`
	GoProcessRSSMB   float64 `json:"go_process_rss_mb"`
	PeakTotalLocks   int64   `json:"peak_total_locks"`
	PeakWaitingLocks int64   `json:"peak_waiting_locks"`
	DeadlocksDelta   int64   `json:"deadlocks_delta"`
}

type BenchOutput struct {
	TimestampUTC   string                      `json:"timestamp_utc"`
	Hardware       HardwareInfo                `json:"hardware"`
	Scenarios      []ScenarioResult            `json:"scenarios"`
	Reconciliation ledger.ReconciliationReport `json:"reconciliation"`
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	const poolMaxConns int32 = 160
	env, err := testutil.StartEnv(ctx, poolMaxConns)
	if err != nil {
		panic(err)
	}
	defer env.Close()

	tel, err := telemetry.New("core-zero-bench", env.Pool)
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
	if os.Getenv("CORE_ZERO_HOT_BATCH_ENABLED") == "true" {
		cfg := ledger.DefaultHotBatchConfig()
		cfg.Enabled = true
		if v, pErr := strconv.Atoi(os.Getenv("CORE_ZERO_HOT_BATCH_MAX_SIZE")); pErr == nil && v > 0 {
			cfg.MaxBatchSize = v
		}
		if v, pErr := strconv.Atoi(os.Getenv("CORE_ZERO_HOT_BATCH_WINDOW_US")); pErr == nil && v > 0 {
			cfg.MaxWindow = time.Duration(v) * time.Microsecond
		}
		if v, pErr := strconv.Atoi(os.Getenv("CORE_ZERO_HOT_BATCH_MAX_QUEUE")); pErr == nil && v > 0 {
			cfg.MaxQueuePerWallet = v
		}
		svc.SetHotBatchConfig(cfg)
		defer func() { _ = svc.Close(context.Background()) }()
	}
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		panic(err)
	}

	hw := collectHardwareInfo(ctx, env.Pool, env.Mode, poolMaxConns)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		panic(err)
	}

	var results []ScenarioResult

	// 1. 100 concorrentes (multi-wallet e hot-wallet)
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "100_concurrent_multi_wallet", 100, 100, 20, false))
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "100_concurrent_hot_wallet", 100, 100, 2, true))

	// 2. 500 concorrentes (multi-wallet e hot-wallet)
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "500_concurrent_multi_wallet", 500, 500, 40, false))
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "500_concurrent_hot_wallet", 500, 500, 2, true))

	// 3. 1.000 concorrentes (multi-wallet e hot-wallet)
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "1000_concurrent_multi_wallet", 1000, 1000, 64, false))
	results = append(results, runTransferBenchmark(ctx, env.Pool, svc, "1000_concurrent_hot_wallet", 1000, 1000, 2, true))

	// 4. 10.000 operações acumuladas (workload misto: transfers + reserve/capture + reserve/release + reversals)
	results = append(results, runMixed10kBenchmark(ctx, env.Pool, svc, house.ID))

	// 5. Reconciliação completa pós-10.000 operações
	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "bench", ID: "runner"})
	if err != nil {
		panic(err)
	}

	out := BenchOutput{
		TimestampUTC:   time.Now().UTC().Format(time.RFC3339),
		Hardware:       hw,
		Scenarios:      results,
		Reconciliation: rep,
	}

	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	if err := enc.Encode(out); err != nil {
		panic(err)
	}
	if rep.DiscrepancyCount != 0 {
		os.Exit(2)
	}
}

func runTransferBenchmark(
	ctx context.Context,
	pool *pgxpool.Pool,
	svc *ledger.Service,
	name string,
	totalOps int,
	concurrency int,
	numWallets int,
	hotWallet bool,
) ScenarioResult {
	wallets := make([]ledger.WalletDTO, numWallets)
	for i := 0; i < numWallets; i++ {
		wRes, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
			OwnerID:        fmt.Sprintf("%s-w-%d-%s", name, i, uuid.NewString()[:8]),
			IdempotencyKey: fmt.Sprintf("cw-%s-%d", name, i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		})
		if err != nil {
			panic(err)
		}
		if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
			WalletID:       wRes.Value.ID,
			Amount:         10_000_000,
			ReferenceID:    fmt.Sprintf("seed-%s-%d", name, i),
			IdempotencyKey: fmt.Sprintf("gr-%s-%d", name, i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		}); err != nil {
			panic(err)
		}
		wallets[i] = wRes.Value
	}

	return executeBenchLoop(ctx, pool, name, totalOps, concurrency, func(idx int) error {
		from := wallets[idx%numWallets]
		to := wallets[(idx+1)%numWallets]
		if hotWallet {
			from = wallets[0]
			to = wallets[1]
		}
		_, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   from.ID,
			ToWalletID:     to.ID,
			Amount:         1,
			ReferenceID:    fmt.Sprintf("%s-tr-%d", name, idx),
			IdempotencyKey: fmt.Sprintf("%s-k-%d", name, idx),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		})
		return err
	})
}

func runMixed10kBenchmark(ctx context.Context, pool *pgxpool.Pool, svc *ledger.Service, houseID uuid.UUID) ScenarioResult {
	const numWallets = 48
	wallets := make([]ledger.WalletDTO, numWallets)
	for i := 0; i < numWallets; i++ {
		wRes, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
			OwnerID:        fmt.Sprintf("mix10k-w-%d-%s", i, uuid.NewString()[:8]),
			IdempotencyKey: fmt.Sprintf("mix10k-cw-%d", i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		})
		if err != nil {
			panic(err)
		}
		if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
			WalletID:       wRes.Value.ID,
			Amount:         50_000_000,
			ReferenceID:    fmt.Sprintf("mix10k-seed-%d", i),
			IdempotencyKey: fmt.Sprintf("mix10k-gr-%d", i),
			Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
		}); err != nil {
			panic(err)
		}
		wallets[i] = wRes.Value
	}

	// 10.000 iterações onde cada unidade executa uma operação de negócio (60% transfer, 20% reserve+capture, 10% reserve+release, 10% transfer+reverse)
	return executeBenchLoop(ctx, pool, "10000_accumulated_mixed", 10_000, 64, func(idx int) error {
		from := wallets[idx%numWallets]
		to := wallets[(idx*7+1)%numWallets]
		if from.ID == to.ID {
			to = wallets[(idx+1)%numWallets]
		}
		mod := idx % 10
		switch {
		case mod < 6:
			_, err := svc.Transfer(ctx, ledger.TransferRequest{
				FromWalletID:   from.ID,
				ToWalletID:     to.ID,
				Amount:         5,
				ReferenceID:    fmt.Sprintf("m10k-tr-%d", idx),
				IdempotencyKey: fmt.Sprintf("m10k-tr-k-%d", idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			return err
		case mod < 8:
			rRes, err := svc.Reserve(ctx, ledger.ReserveRequest{
				SourceWalletID:      from.ID,
				DestinationWalletID: houseID,
				Amount:              10,
				ReferenceID:         fmt.Sprintf("m10k-rc-%d", idx),
				TTLSeconds:          300,
				IdempotencyKey:      fmt.Sprintf("m10k-r-k-%d", idx),
				Actor:               ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			if err != nil {
				return err
			}
			capAmt := int64(8)
			_, err = svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
				ReservationID:  rRes.Value.ID,
				Amount:         &capAmt,
				IdempotencyKey: fmt.Sprintf("m10k-c-k-%d", idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			return err
		case mod == 8:
			rRes, err := svc.Reserve(ctx, ledger.ReserveRequest{
				SourceWalletID:      from.ID,
				DestinationWalletID: houseID,
				Amount:              10,
				ReferenceID:         fmt.Sprintf("m10k-rr-%d", idx),
				TTLSeconds:          300,
				IdempotencyKey:      fmt.Sprintf("m10k-rr-k-%d", idx),
				Actor:               ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			if err != nil {
				return err
			}
			_, err = svc.ReleaseReservation(ctx, ledger.ReleaseReservationRequest{
				ReservationID:  rRes.Value.ID,
				IdempotencyKey: fmt.Sprintf("m10k-rel-k-%d", idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			return err
		default:
			tRes, err := svc.Transfer(ctx, ledger.TransferRequest{
				FromWalletID:   from.ID,
				ToWalletID:     to.ID,
				Amount:         4,
				ReferenceID:    fmt.Sprintf("m10k-rv-%d", idx),
				IdempotencyKey: fmt.Sprintf("m10k-rv-k-%d", idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			if err != nil {
				return err
			}
			_, err = svc.ReverseTransaction(ctx, ledger.ReverseTransactionRequest{
				TransactionID:  tRes.Value.ID,
				Reason:         "bench reversal",
				IdempotencyKey: fmt.Sprintf("m10k-rev-k-%d", idx),
				Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
			})
			return err
		}
	})
}

func executeBenchLoop(
	ctx context.Context,
	pool *pgxpool.Pool,
	name string,
	totalOps int,
	concurrency int,
	op func(idx int) error,
) ScenarioResult {
	jobs := make(chan int, totalOps)
	for i := 0; i < totalOps; i++ {
		jobs <- i
	}
	close(jobs)

	var (
		mu             sync.Mutex
		succLats       = make([]float64, 0, totalOps)
		errLats        = make([]float64, 0)
		succCount      int64
		bizErrCount    int64
		unexpectedErrs int64
	)

	deadlocksBefore := readDeadlocks(ctx, pool)
	var peakTotalLocks, peakWaitLocks atomic.Int64
	samplerCtx, stopSampler := context.WithCancel(ctx)
	var samplerWG sync.WaitGroup
	samplerWG.Add(1)
	go func() {
		defer samplerWG.Done()
		t := time.NewTicker(15 * time.Millisecond)
		defer t.Stop()
		for {
			sampleLocks(samplerCtx, pool, &peakTotalLocks, &peakWaitLocks)
			select {
			case <-samplerCtx.Done():
				return
			case <-t.C:
			}
		}
	}()

	ruBefore := getRusage()
	cpuIdleBefore, cpuTotalBefore := readProcStatCPU()
	start := time.Now()

	var wg sync.WaitGroup
	for w := 0; w < concurrency; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			localSucc := make([]float64, 0, totalOps/concurrency+4)
			localErr := make([]float64, 0)
			for idx := range jobs {
				t0 := time.Now()
				err := op(idx)
				latMs := float64(time.Since(t0).Nanoseconds()) / 1e6
				if err == nil {
					atomic.AddInt64(&succCount, 1)
					localSucc = append(localSucc, latMs)
				} else if isExpectedBusinessErr(err) {
					atomic.AddInt64(&bizErrCount, 1)
					localErr = append(localErr, latMs)
				} else {
					atomic.AddInt64(&unexpectedErrs, 1)
					localErr = append(localErr, latMs)
				}
			}
			mu.Lock()
			succLats = append(succLats, localSucc...)
			errLats = append(errLats, localErr...)
			mu.Unlock()
		}()
	}
	wg.Wait()

	elapsed := time.Since(start)
	stopSampler()
	samplerWG.Wait()

	ruAfter := getRusage()
	cpuIdleAfter, cpuTotalAfter := readProcStatCPU()
	deadlocksAfter := readDeadlocks(ctx, pool)

	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)

	durMs := float64(elapsed.Nanoseconds()) / 1e6
	throughput := float64(totalOps) / elapsed.Seconds()
	totalErrs := bizErrCount + unexpectedErrs
	errRate := (float64(totalErrs) / float64(totalOps)) * 100.0

	var hostCPUPct float64
	if cpuTotalAfter > cpuTotalBefore {
		idleDelta := float64(cpuIdleAfter - cpuIdleBefore)
		totDelta := float64(cpuTotalAfter - cpuTotalBefore)
		hostCPUPct = (1.0 - idleDelta/totDelta) * 100.0
	}

	return ScenarioResult{
		Name:             name,
		TotalOps:         totalOps,
		Concurrency:      concurrency,
		DurationMs:       durMs,
		ThroughputOpsSec: throughput,
		SuccessCount:     succCount,
		BusinessErrCount: bizErrCount,
		UnexpectedErrs:   unexpectedErrs,
		ErrorRatePct:     errRate,
		SuccessP50Ms:     percentile(succLats, 0.50),
		SuccessP95Ms:     percentile(succLats, 0.95),
		SuccessP99Ms:     percentile(succLats, 0.99),
		ErrorP95Ms:       percentile(errLats, 0.95),
		GoCPUUserMs:      timevalMs(ruAfter.Utime) - timevalMs(ruBefore.Utime),
		GoCPUSysMs:       timevalMs(ruAfter.Stime) - timevalMs(ruBefore.Stime),
		HostCPUBusyPct:   hostCPUPct,
		GoHeapAllocMB:    float64(ms.HeapAlloc) / (1024 * 1024),
		GoProcessRSSMB:   readProcessRSSMB(),
		PeakTotalLocks:   peakTotalLocks.Load(),
		PeakWaitingLocks: peakWaitLocks.Load(),
		DeadlocksDelta:   deadlocksAfter - deadlocksBefore,
	}
}

func isExpectedBusinessErr(err error) bool {
	return errors.Is(err, domain.ErrInsufficientFunds) ||
		errors.Is(err, domain.ErrIdempotencyConflict) ||
		errors.Is(err, domain.ErrReservationNotPending)
}

func percentile(vals []float64, p float64) float64 {
	if len(vals) == 0 {
		return 0
	}
	cp := make([]float64, len(vals))
	copy(cp, vals)
	sort.Float64s(cp)
	idx := int(float64(len(cp)-1) * p)
	return cp[idx]
}

func sampleLocks(ctx context.Context, pool *pgxpool.Pool, peakTotal, peakWait *atomic.Int64) {
	var total, waiting int64
	err := pool.QueryRow(ctx, `
		SELECT
			COUNT(*)::bigint,
			COUNT(*) FILTER (WHERE NOT granted)::bigint
		FROM pg_locks
		WHERE pid <> pg_backend_pid()
	`).Scan(&total, &waiting)
	if err != nil {
		return
	}
	updateMax(peakTotal, total)
	updateMax(peakWait, waiting)
}

func updateMax(target *atomic.Int64, val int64) {
	for {
		cur := target.Load()
		if val <= cur {
			return
		}
		if target.CompareAndSwap(cur, val) {
			return
		}
	}
}

func readDeadlocks(ctx context.Context, pool *pgxpool.Pool) int64 {
	var d int64
	_ = pool.QueryRow(ctx, "SELECT COALESCE(deadlocks, 0) FROM pg_stat_database WHERE datname = current_database()").Scan(&d)
	return d
}

func getRusage() syscall.Rusage {
	var ru syscall.Rusage
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru)
	return ru
}

func timevalMs(tv syscall.Timeval) float64 {
	return float64(tv.Sec)*1000.0 + float64(tv.Usec)/1000.0
}

func readProcStatCPU() (idle uint64, total uint64) {
	b, err := os.ReadFile("/proc/stat")
	if err != nil {
		return 0, 0
	}
	firstLine := strings.SplitN(string(b), "\n", 2)[0]
	fields := strings.Fields(firstLine)
	if len(fields) < 5 {
		return 0, 0
	}
	for i := 1; i < len(fields); i++ {
		v, _ := strconv.ParseUint(fields[i], 10, 64)
		total += v
		if i == 4 || i == 5 { // idle + iowait
			idle += v
		}
	}
	return idle, total
}

func readProcessRSSMB() float64 {
	b, err := os.ReadFile("/proc/self/status")
	if err != nil {
		return 0
	}
	for _, line := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(line, "VmRSS:") {
			fields := strings.Fields(line)
			if len(fields) >= 2 {
				kb, _ := strconv.ParseFloat(fields[1], 64)
				return kb / 1024.0
			}
		}
	}
	return 0
}

func collectHardwareInfo(ctx context.Context, pool *pgxpool.Pool, envMode string, maxConns int32) HardwareInfo {
	info := HardwareInfo{
		OS:        runtime.GOOS,
		Arch:      runtime.GOARCH,
		GoVersion: runtime.Version(),
		NumCPU:    runtime.NumCPU(),
		MaxConns:  maxConns,
		EnvMode:   envMode,
	}
	if b, err := os.ReadFile("/proc/cpuinfo"); err == nil {
		for _, line := range strings.Split(string(b), "\n") {
			if strings.HasPrefix(line, "model name") {
				parts := strings.SplitN(line, ":", 2)
				if len(parts) == 2 {
					info.CPUModel = strings.TrimSpace(parts[1])
					break
				}
			}
		}
	}
	if b, err := os.ReadFile("/proc/meminfo"); err == nil {
		for _, line := range strings.Split(string(b), "\n") {
			if strings.HasPrefix(line, "MemTotal:") {
				fields := strings.Fields(line)
				if len(fields) >= 2 {
					kb, _ := strconv.ParseInt(fields[1], 10, 64)
					info.TotalRAMMB = kb / 1024
					break
				}
			}
		}
	}
	_ = pool.QueryRow(ctx, "SELECT version()").Scan(&info.PostgresVer)
	_ = pool.QueryRow(ctx, "SHOW synchronous_commit").Scan(&info.SyncCommit)
	return info
}
