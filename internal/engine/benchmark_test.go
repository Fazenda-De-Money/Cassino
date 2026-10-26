package engine_test

import (
	"context"
	"path/filepath"
	"sync/atomic"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func BenchmarkEngine_PlayRound_InMemory(b *testing.B) {
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 1_000_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("p-bench"), "init", 1_000_000_000)
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("bench-mem", nil)
	eng, _ := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)
	ctx := context.Background()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := eng.PlayRound(ctx, engine.PlayRequest{
			RoundID:      "bm-" + itoa(i),
			SessionID:    "bench-mem",
			PlayerID:     "p-bench",
			ModelID:      "slots_3x1",
			ModelVersion: "v1.0.0",
			SeedID:       commit.SeedID,
			Stake:        100,
			BetParams:    map[string]any{},
		}); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkEngine_PlayRound_WAL(b *testing.B) {
	tmpDir := b.TempDir()
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 1_000_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("p-bench"), "init", 1_000_000_000)
	store, err := engine.NewRoundStore(filepath.Join(tmpDir, "rounds.wal.jsonl"), false)
	if err != nil {
		b.Fatal(err)
	}
	defer store.Close()
	auditLog, err := audit.NewLogger(filepath.Join(tmpDir, "audit.jsonl"))
	if err != nil {
		b.Fatal(err)
	}
	defer auditLog.Close()

	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("bench-wal", nil)
	eng, _ := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)
	ctx := context.Background()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := eng.PlayRound(ctx, engine.PlayRequest{
			RoundID:      "bw-" + itoa(i),
			SessionID:    "bench-wal",
			PlayerID:     "p-bench",
			ModelID:      "slots_3x1",
			ModelVersion: "v1.0.0",
			SeedID:       commit.SeedID,
			Stake:        100,
			BetParams:    map[string]any{},
		}); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkEngine_PlayRound_Parallel(b *testing.B) {
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 10_000_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("p-bench"), "init", 10_000_000_000)
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("bench-par", nil)
	eng, _ := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)
	ctx := context.Background()
	var counter atomic.Int64

	b.ResetTimer()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			id := int(counter.Add(1))
			if _, err := eng.PlayRound(ctx, engine.PlayRequest{
				RoundID:      "bp-" + itoa(id),
				SessionID:    "bench-par",
				PlayerID:     "p-bench",
				ModelID:      "coinflip",
				ModelVersion: "v1.0.0",
				SeedID:       commit.SeedID,
				Stake:        100,
				BetParams:    map[string]any{"choice": "CARA"},
			}); err != nil {
				b.Fatal(err)
			}
		}
	})
}

func BenchmarkEngine_PlayRound_DurableWAL(b *testing.B) {
	tmpDir := b.TempDir()
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 1_000_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("p-bench"), "init", 1_000_000_000)

	seedWAL, events, err := rng.OpenSeedWALStore(filepath.Join(tmpDir, "seeds.wal.jsonl"), true)
	if err != nil {
		b.Fatal(err)
	}
	defer seedWAL.Close()
	rngProv, err := rng.NewCryptoProviderWithStore(seedWAL, events)
	if err != nil {
		b.Fatal(err)
	}
	store, err := engine.NewRoundStore(filepath.Join(tmpDir, "rounds.wal.jsonl"), true)
	if err != nil {
		b.Fatal(err)
	}
	defer store.Close()
	auditLog, err := audit.NewLogger(filepath.Join(tmpDir, "audit.jsonl"))
	if err != nil {
		b.Fatal(err)
	}
	defer auditLog.Close()

	commit, err := rngProv.CreateSeedPair("bench-durable", nil)
	if err != nil {
		b.Fatal(err)
	}
	eng, err := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)
	if err != nil {
		b.Fatal(err)
	}
	ctx := context.Background()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := eng.PlayRound(ctx, engine.PlayRequest{
			RoundID:      "bd-" + itoa(i),
			SessionID:    "bench-durable",
			PlayerID:     "p-bench",
			ModelID:      "slots_3x1",
			ModelVersion: "v1.0.0",
			SeedID:       commit.SeedID,
			Stake:        100,
			BetParams:    map[string]any{},
		}); err != nil {
			b.Fatal(err)
		}
	}
}
