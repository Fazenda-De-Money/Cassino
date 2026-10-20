package engine_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func TestRoundStore_TornTailRecoveryMidFileTamperAndAtomicCompaction(t *testing.T) {
	tmpDir := t.TempDir()
	walPath := filepath.Join(tmpDir, "rounds.wal.jsonl")
	seedWalPath := filepath.Join(tmpDir, "seeds.wal.jsonl")

	seedStore, seedEvs, err := rng.OpenSeedWALStore(seedWalPath, true)
	if err != nil {
		t.Fatal(err)
	}
	rngProv, err := rng.NewCryptoProviderWithStore(seedStore, seedEvs)
	if err != nil {
		t.Fatal(err)
	}
	commit, err := rngProv.CreateSeedPair("sess-persist", nil)
	if err != nil {
		t.Fatal(err)
	}

	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 10_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("player-1"), "init", 50_000)
	store, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, _ := audit.NewLogger("")
	eng, _ := engine.NewEngine(rngProv, model.NewDefaultRegistry(), wallet.NewLedgerAdapter(l), store, auditLog)

	for i := 1; i <= 3; i++ {
		if _, err := eng.PlayRound(context.Background(), engine.PlayRequest{
			RoundID:      "p-r-" + itoa(i),
			SessionID:    "sess-persist",
			PlayerID:     "player-1",
			ModelID:      "coinflip",
			ModelVersion: "v1.0.0",
			SeedID:       commit.SeedID,
			Stake:        500,
			BetParams:    map[string]any{"choice": "CARA"},
		}); err != nil {
			t.Fatal(err)
		}
	}

	// Compaction deve reduzir linhas mantendo exatamente as 3 rodadas íntegras
	rawBefore, _ := os.ReadFile(walPath)
	linesBefore := len(strings.Split(strings.TrimSpace(string(rawBefore)), "\n"))
	if err := store.Compact(); err != nil {
		t.Fatal(err)
	}
	rawAfter, _ := os.ReadFile(walPath)
	linesAfter := len(strings.Split(strings.TrimSpace(string(rawAfter)), "\n"))
	if linesAfter != 3 || linesAfter >= linesBefore {
		t.Fatalf("expected 3 compacted lines (< %d), got %d", linesBefore, linesAfter)
	}
	_ = store.Close()
	_ = seedStore.Close()

	// Simula torn tail no EOF
	f, err := os.OpenFile(walPath, os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = f.WriteString(`{"seq":4,"checksum":"partial","record":{"round_id":"torn"`)
	_ = f.Close()

	reloaded, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatalf("expected torn tail recovery, got %v", err)
	}
	if len(reloaded.AllRounds()) != 3 {
		t.Fatalf("expected 3 rounds after torn tail recovery, got %d", len(reloaded.AllRounds()))
	}
	_ = reloaded.Close()

	// Corrupção no MEIO do arquivo deve falhar com ErrTamperedRecord
	corruptBytes, _ := os.ReadFile(walPath)
	tampered := strings.Replace(string(corruptBytes), `"player-1"`, `"attacker-1"`, 1)
	tamperedPath := filepath.Join(tmpDir, "tampered.wal.jsonl")
	_ = os.WriteFile(tamperedPath, []byte(tampered), 0o600)
	if _, err := engine.NewRoundStore(tamperedPath, true); !errors.Is(err, engine.ErrTamperedRecord) {
		t.Fatalf("expected ErrTamperedRecord on mid-file tamper, got %v", err)
	}
}
