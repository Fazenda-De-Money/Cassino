package engine_test

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func TestEngineFailClosed_RetiredSeedOrClosedSeedWALCancelsReserveWithoutFakeOutcome(t *testing.T) {
	tmp := t.TempDir()
	seedWAL, events, err := rng.OpenSeedWALStore(filepath.Join(tmp, "seeds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	cp, err := rng.NewCryptoProviderWithStore(seedWAL, events)
	if err != nil {
		t.Fatal(err)
	}
	commit, err := cp.CreateSeedPair("sess-fc", nil)
	if err != nil {
		t.Fatal(err)
	}

	l := ledger.New()
	_, _, _ = l.GrantCredits("house", ledger.SystemHouseAccount, "init", 100_000)
	_, _, _ = l.GrantCredits("player", ledger.PlayerAvailableAccount("player-fc"), "init", 10_000)
	roundStore, err := engine.NewRoundStore(filepath.Join(tmp, "rounds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	defer roundStore.Close()
	auditLog, err := audit.NewLogger(filepath.Join(tmp, "audit.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	defer auditLog.Close()

	eng, err := engine.NewEngine(cp, model.NewDefaultRegistry(), wallet.NewLedgerAdapter(l), roundStore, auditLog)
	if err != nil {
		t.Fatal(err)
	}

	// Fecha SeedWAL antes do sorteio (simula falha persistência de nonce durante PlayRound).
	if err := seedWAL.Close(); err != nil {
		t.Fatal(err)
	}

	rec, err := eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "round-rng-wal-closed",
		SessionID:    "sess-fc",
		PlayerID:     "player-fc",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if err == nil {
		t.Fatal("PlayRound deveria falhar fechado quando SeedWAL está indisponível")
	}
	if rec == nil || rec.State != engine.StateCancelled || rec.Outcome != nil {
		t.Fatalf("esperado CANCELLED sem outcome inventado, obtido %+v", rec)
	}
	avail, reserved := l.Balance("player-fc")
	if avail != 10_000 || reserved != 0 {
		t.Fatalf("reserva deveria ter sido estornada: avail=%d reserved=%d", avail, reserved)
	}
}

func TestEngineFailClosed_UnknownSeedRejectedBeforeReservation(t *testing.T) {
	l := ledger.New()
	_, _, _ = l.GrantCredits("player", ledger.PlayerAvailableAccount("player-fc2"), "init", 10_000)
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	cp := rng.NewCryptoProvider()

	eng, err := engine.NewEngine(cp, model.NewDefaultRegistry(), wallet.NewLedgerAdapter(l), store, auditLog)
	if err != nil {
		t.Fatal(err)
	}

	_, err = eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "round-missing-seed",
		SessionID:    "sess-missing",
		PlayerID:     "player-fc2",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       "seed_inexistente",
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, rng.ErrSeedNotFound) {
		t.Fatalf("esperado ErrSeedNotFound, obtido %v", err)
	}
	if _, found := eng.GetRound("round-missing-seed"); found {
		t.Fatal("nenhuma rodada deveria ser persistida quando semente é inexistente")
	}
	avail, reserved := l.Balance("player-fc2")
	if avail != 10_000 || reserved != 0 {
		t.Fatalf("saldo não deveria ser tocado: avail=%d reserved=%d", avail, reserved)
	}
}
