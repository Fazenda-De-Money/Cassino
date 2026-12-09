package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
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

type MatrixPoint struct {
	Sweep            string  `json:"sweep"`
	BatchSize        int     `json:"batch_size"`
	WindowUs         int64   `json:"window_us"`
	Concurrency      int     `json:"concurrency"`
	TotalOps         int     `json:"total_ops"`
	DurationMs       float64 `json:"duration_ms"`
	ThroughputOpsSec float64 `json:"throughput_ops_sec"`
	P50Ms            float64 `json:"p50_ms"`
	P95Ms            float64 `json:"p95_ms"`
	P99Ms            float64 `json:"p99_ms"`
	ErrorCount       int64   `json:"error_count"`
	ErrorRatePct     float64 `json:"error_rate_pct"`
	DeadlocksDelta   int64   `json:"deadlocks_delta"`
}

type OptimalRecommendation struct {
	BatchSize        int     `json:"batch_size"`
	WindowUs         int64   `json:"window_us"`
	Concurrency      int     `json:"concurrency"`
	ThroughputOpsSec float64 `json:"throughput_ops_sec"`
	P99Ms            float64 `json:"p99_ms"`
}

type BatchMatrixReport struct {
	TimestampUTC   string                      `json:"timestamp_utc"`
	SyncCommit     string                      `json:"synchronous_commit"`
	Points         []MatrixPoint               `json:"points"`
	Optimal        OptimalRecommendation       `json:"optimal"`
	Reconciliation ledger.ReconciliationReport `json:"reconciliation"`
}

func main() {
	outPath := flag.String("out", ".runtime-nextgen/batch-matrix.json", "output path for batch matrix JSON")
	flag.Parse()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	env, err := testutil.StartEnv(ctx, 160)
	if err != nil {
		panic(err)
	}
	defer env.Close()

	var syncCommit string
	if err := env.Pool.QueryRow(ctx, "SHOW synchronous_commit").Scan(&syncCommit); err != nil {
		panic(err)
	}

	tel, err := telemetry.New("core-zero-batchbench", env.Pool)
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
	defer func() { _ = svc.Close(context.Background()) }()

	wA := seedHotWallet(ctx, svc, "matrix-hot-a")
	wB := seedHotWallet(ctx, svc, "matrix-hot-b")

	var points []MatrixPoint

	// 1. Varredura de tamanho de lote: {1,2,4,8,16,32,64} em window=2ms, concurrency=500.
	batchSizes := []int{1, 2, 4, 8, 16, 32, 64}
	bestBatch := 16
	bestBatchTPS := -1.0
	for _, b := range batchSizes {
		pt := runMatrixPoint(ctx, env.Pool, svc, wA, wB, "batch_size", b, 2000*time.Microsecond, 500, 1000)
		points = append(points, pt)
		if pt.ErrorCount == 0 && pt.ThroughputOpsSec > bestBatchTPS {
			bestBatchTPS = pt.ThroughputOpsSec
			bestBatch = b
		}
	}

	// 2. Varredura de janela: {0.5ms,1ms,2ms,5ms,10ms} no melhor tamanho de lote.
	windowsUs := []int64{500, 1000, 2000, 5000, 10000}
	bestWinUs := int64(2000)
	bestWinTPS := -1.0
	for _, wus := range windowsUs {
		pt := runMatrixPoint(ctx, env.Pool, svc, wA, wB, "window_us", bestBatch, time.Duration(wus)*time.Microsecond, 500, 1000)
		points = append(points, pt)
		if pt.ErrorCount == 0 && pt.ThroughputOpsSec > bestWinTPS {
			bestWinTPS = pt.ThroughputOpsSec
			bestWinUs = wus
		}
	}

	// 3. Varredura de concorrência: {10,50,100,500,1000} comparando default (batch=1) vs ótimo.
	for _, conc := range []int{10, 50, 100, 500, 1000} {
		totalOps := conc * 2
		if totalOps < 300 {
			totalOps = 300
		}
		points = append(points, runMatrixPoint(ctx, env.Pool, svc, wA, wB, "concurrency_baseline", 1, 0, conc, totalOps))
		points = append(points, runMatrixPoint(ctx, env.Pool, svc, wA, wB, "concurrency_batcher", bestBatch, time.Duration(bestWinUs)*time.Microsecond, conc, totalOps))
	}

	svc.SetHotBatchConfig(ledger.HotBatchConfig{Enabled: false})
	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "batchbench"})
	if err != nil {
		panic(err)
	}

	opt := pickOptimal(points)
	report := BatchMatrixReport{
		TimestampUTC:   time.Now().UTC().Format(time.RFC3339),
		SyncCommit:     syncCommit,
		Points:         points,
		Optimal:        opt,
		Reconciliation: rep,
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o750); err != nil {
		panic(err)
	}
	raw, err := json.MarshalIndent(report, "", "  ")
	if err != nil {
		panic(err)
	}
	if err := os.WriteFile(*outPath, raw, 0o600); err != nil {
		panic(err)
	}
	fmt.Printf("batch-matrix saved to %s (optimal batch=%d window=%dus conc=%d tps=%.2f p99=%.2fms recon=%s)\n",
		*outPath, opt.BatchSize, opt.WindowUs, opt.Concurrency, opt.ThroughputOpsSec, opt.P99Ms, rep.Status)
	if rep.DiscrepancyCount != 0 {
		os.Exit(2)
	}
}

func seedHotWallet(ctx context.Context, svc *ledger.Service, owner string) uuid.UUID {
	cw, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        owner,
		IdempotencyKey: "cw-" + owner + "-" + uuid.NewString(),
		Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
	})
	if err != nil {
		panic(err)
	}
	if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
		WalletID:       cw.Value.ID,
		Amount:         100_000_000,
		ReferenceID:    "seed-" + owner,
		IdempotencyKey: "gr-" + owner + "-" + uuid.NewString(),
		Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
	}); err != nil {
		panic(err)
	}
	return cw.Value.ID
}

func runMatrixPoint(
	ctx context.Context,
	pool *pgxpool.Pool,
	svc *ledger.Service,
	wA, wB uuid.UUID,
	sweep string,
	batchSize int,
	window time.Duration,
	concurrency int,
	totalOps int,
) MatrixPoint {
	if batchSize <= 1 && window == 0 {
		svc.SetHotBatchConfig(ledger.HotBatchConfig{Enabled: false})
	} else {
		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      batchSize,
			MaxWindow:         window,
			MaxQueuePerWallet: 2048,
			MaxLanes:          16,
			IdleTimeout:       100 * time.Millisecond,
		})
	}

	dlBefore := readDeadlocks(ctx, pool)
	latencies := make([]float64, totalOps)
	var errCount atomic.Int64
	var nextIdx atomic.Int64

	start := time.Now()
	var wg sync.WaitGroup
	wg.Add(concurrency)
	for g := 0; g < concurrency; g++ {
		go func() {
			defer wg.Done()
			for {
				idx := int(nextIdx.Add(1) - 1)
				if idx >= totalOps {
					return
				}
				from, to := wA, wB
				if idx%2 == 1 {
					from, to = wB, wA
				}
				opStart := time.Now()
				_, err := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   from,
					ToWalletID:     to,
					Amount:         1,
					ReferenceID:    fmt.Sprintf("mx-%s-%d-%d-%d", sweep, batchSize, concurrency, idx),
					IdempotencyKey: fmt.Sprintf("mxk-%s-%d-%d-%d-%s", sweep, batchSize, concurrency, idx, uuid.NewString()[:8]),
					Actor:          ledger.Actor{Type: "service", ID: "bench-runner"},
				})
				latencies[idx] = float64(time.Since(opStart).Microseconds()) / 1000.0
				if err != nil && !errors.Is(err, domain.ErrInsufficientFunds) {
					errCount.Add(1)
				}
			}
		}()
	}
	wg.Wait()
	dur := time.Since(start)
	dlAfter := readDeadlocks(ctx, pool)

	sort.Float64s(latencies)
	errs := errCount.Load()
	return MatrixPoint{
		Sweep:            sweep,
		BatchSize:        batchSize,
		WindowUs:         window.Microseconds(),
		Concurrency:      concurrency,
		TotalOps:         totalOps,
		DurationMs:       float64(dur.Microseconds()) / 1000.0,
		ThroughputOpsSec: float64(totalOps) / dur.Seconds(),
		P50Ms:            pct(latencies, 0.50),
		P95Ms:            pct(latencies, 0.95),
		P99Ms:            pct(latencies, 0.99),
		ErrorCount:       errs,
		ErrorRatePct:     (float64(errs) / float64(totalOps)) * 100.0,
		DeadlocksDelta:   dlAfter - dlBefore,
	}
}

func readDeadlocks(ctx context.Context, pool *pgxpool.Pool) int64 {
	var dl int64
	_ = pool.QueryRow(ctx, "SELECT COALESCE(deadlocks, 0) FROM pg_stat_database WHERE datname = current_database()").Scan(&dl)
	return dl
}

func pct(sorted []float64, p float64) float64 {
	if len(sorted) == 0 {
		return 0
	}
	pos := int(math.Ceil(p*float64(len(sorted)))) - 1
	if pos < 0 {
		pos = 0
	}
	if pos >= len(sorted) {
		pos = len(sorted) - 1
	}
	return sorted[pos]
}

func pickOptimal(points []MatrixPoint) OptimalRecommendation {
	var best MatrixPoint
	found := false
	for _, pt := range points {
		if pt.Sweep == "concurrency_baseline" || pt.ErrorCount > 0 {
			continue
		}
		if !found || pt.ThroughputOpsSec > best.ThroughputOpsSec {
			best = pt
			found = true
		}
	}
	return OptimalRecommendation{
		BatchSize:        best.BatchSize,
		WindowUs:         best.WindowUs,
		Concurrency:      best.Concurrency,
		ThroughputOpsSec: best.ThroughputOpsSec,
		P99Ms:            best.P99Ms,
	}
}
