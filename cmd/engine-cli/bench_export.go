package main

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func runExportDraws(args []string) error {
	fs := flag.NewFlagSet("export-draws", flag.ExitOnError)
	modelID := fs.String("model", "roulette_eu", "coinflip|dice|roulette_eu|slots_3x1")
	rounds := fs.Int("rounds", 100000, "quantidade de rodadas")
	outPath := fs.String("out", "reports/stats/go_draws.jsonl", "caminho do JSONL")
	if err := fs.Parse(args); err != nil {
		return err
	}

	reg := model.NewDefaultRegistry()
	m, err := reg.Get(*modelID, "v1.0.0")
	if err != nil {
		return err
	}

	var rawParams map[string]any
	switch *modelID {
	case "coinflip":
		rawParams = map[string]any{"choice": "CARA"}
	case "dice":
		rawParams = map[string]any{"mode": "EXACT", "target": 6}
	case "roulette_eu":
		rawParams = map[string]any{"mode": "STRAIGHT", "number": 17}
	case "slots_3x1":
		rawParams = map[string]any{}
	default:
		return fmt.Errorf("modelo inválido: %s", *modelID)
	}
	validated, err := m.ValidateParams(rawParams)
	if err != nil {
		return err
	}

	rngProv := rng.NewCryptoProvider()
	commit, err := rngProv.CreateSeedPair("export-session", nil)
	if err != nil {
		return err
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o750); err != nil {
		return err
	}
	f, err := os.Create(*outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	bw := bufio.NewWriterSize(f, 256*1024)
	defer bw.Flush()

	type row struct {
		ModelID       string   `json:"model_id"`
		Nonce         uint64   `json:"nonce"`
		Label         string   `json:"label"`
		Value         string   `json:"value"`
		Symbols       []string `json:"symbols,omitempty"`
		Won           bool     `json:"won"`
		MultiplierNum int64    `json:"multiplier_num"`
		MultiplierDen int64    `json:"multiplier_den"`
	}

	for i := 0; i < *rounds; i++ {
		alloc, err := rngProv.AllocateRoundStream("export-session", commit.SeedID)
		if err != nil {
			return err
		}
		out, err := m.Evaluate(alloc.Stream, validated)
		if err != nil {
			return err
		}
		line, err := json.Marshal(row{
			ModelID:       *modelID,
			Nonce:         alloc.Nonce,
			Label:         out.Label,
			Value:         out.Value,
			Symbols:       out.Symbols,
			Won:           out.Won,
			MultiplierNum: out.MultiplierNum,
			MultiplierDen: out.MultiplierDen,
		})
		if err != nil {
			return err
		}
		if _, err := bw.Write(append(line, '\n')); err != nil {
			return err
		}
	}
	return nil
}

func percentileNs(sorted []int64, p float64) float64 {
	if len(sorted) == 0 {
		return 0
	}
	idx := int(float64(len(sorted)-1) * p)
	return float64(sorted[idx])
}

func runBenchLatency(args []string) error {
	fs := flag.NewFlagSet("bench-latency", flag.ExitOnError)
	iters := fs.Int("iters", 20000, "iterações por camada")
	outPath := fs.String("out", "reports/benchmarks/latency-breakdown.json", "arquivo JSON de saída")
	if err := fs.Parse(args); err != nil {
		return err
	}

	rngProv := rng.NewCryptoProvider()
	commit, err := rngProv.CreateSeedPair("bench-lat", nil)
	if err != nil {
		return err
	}
	reg := model.NewDefaultRegistry()
	slotsModel, err := reg.Get("slots_3x1", "v1.0.0")
	if err != nil {
		return err
	}
	slotsParams, err := slotsModel.ValidateParams(map[string]any{})
	if err != nil {
		return err
	}

	rngNs := make([]int64, *iters)
	mathNs := make([]int64, *iters)
	settleNs := make([]int64, *iters)
	e2eNs := make([]int64, *iters)

	l := ledger.New()
	if _, _, err := l.GrantCredits("mint-h", ledger.SystemHouseAccount, "init", 10_000_000_000); err != nil {
		return err
	}
	if _, _, err := l.GrantCredits("mint-p", ledger.PlayerAvailableAccount("p-bench"), "init", 10_000_000_000); err != nil {
		return err
	}
	wal := wallet.NewLedgerAdapter(l)
	store, err := engine.NewRoundStore("", false)
	if err != nil {
		return err
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		return err
	}
	eng, err := engine.NewEngine(rngProv, reg, wal, store, auditLog)
	if err != nil {
		return err
	}
	ctx := context.Background()

	// Warmup
	for i := 0; i < 500; i++ {
		alloc, err := rngProv.AllocateRoundStream("bench-lat", commit.SeedID)
		if err != nil {
			return err
		}
		if _, err := slotsModel.Evaluate(alloc.Stream, slotsParams); err != nil {
			return err
		}
	}

	tStartTotal := time.Now()
	for i := 0; i < *iters; i++ {
		t0 := time.Now()
		alloc, err := rngProv.AllocateRoundStream("bench-lat", commit.SeedID)
		if err != nil {
			return err
		}
		if _, err := alloc.Stream.Uint64n(32); err != nil {
			return err
		}
		t1 := time.Now()
		rngNs[i] = t1.Sub(t0).Nanoseconds()

		allocM, err := rngProv.AllocateRoundStream("bench-lat", commit.SeedID)
		if err != nil {
			return err
		}
		t2 := time.Now()
		if _, err := slotsModel.Evaluate(allocM.Stream, slotsParams); err != nil {
			return err
		}
		t3 := time.Now()
		mathNs[i] = t3.Sub(t2).Nanoseconds()

		rid := fmt.Sprintf("lbench-%d", i)
		resID, _, err := l.Reserve("res:"+rid, "p-bench", rid, 100)
		if err != nil {
			return err
		}
		t4 := time.Now()
		if _, _, err := l.Settle("set:"+rid, resID, "p-bench", rid, 100, 125); err != nil {
			return err
		}
		t5 := time.Now()
		settleNs[i] = t5.Sub(t4).Nanoseconds()

		t6 := time.Now()
		if _, err := eng.PlayRound(ctx, engine.PlayRequest{
			RoundID:      fmt.Sprintf("e2e-%d", i),
			SessionID:    "bench-lat",
			PlayerID:     "p-bench",
			ModelID:      "slots_3x1",
			ModelVersion: "v1.0.0",
			SeedID:       commit.SeedID,
			Stake:        100,
			BetParams:    map[string]any{},
		}); err != nil {
			return err
		}
		t7 := time.Now()
		e2eNs[i] = t7.Sub(t6).Nanoseconds()
	}
	totalWall := time.Since(tStartTotal)

	summarize := func(vals []int64) map[string]float64 {
		sort.Slice(vals, func(i, j int) bool { return vals[i] < vals[j] })
		var sum int64
		for _, v := range vals {
			sum += v
		}
		mean := float64(sum) / float64(len(vals))
		return map[string]float64{
			"mean_ns": mean,
			"p50_ns":  percentileNs(vals, 0.50),
			"p95_ns":  percentileNs(vals, 0.95),
			"p99_ns":  percentileNs(vals, 0.99),
		}
	}

	e2eSummary := summarize(e2eNs)
	report := map[string]any{
		"iterations":         *iters,
		"total_wall_seconds": totalWall.Seconds(),
		"rng_hmac":           summarize(rngNs),
		"math_slots_3x1":     summarize(mathNs),
		"ledger_settle":      summarize(settleNs),
		"engine_e2e_mem":     e2eSummary,
		"e2e_throughput_rps": 1e9 / e2eSummary["mean_ns"],
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o750); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(report, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(*outPath, raw, 0o600); err != nil {
		return err
	}
	fmt.Println(string(raw))
	return nil
}
