package engine_test

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

func setupTestEnv(t *testing.T, initialCredits int64) (*engine.Engine, *rng.CryptoProvider, *model.Registry, *ledger.Ledger, *engine.RoundStore, *audit.Logger, string) {
	t.Helper()
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	if _, _, err := l.GrantCredits("mint-house", ledger.SystemHouseAccount, "init-house", 100_000_000); err != nil {
		t.Fatal(err)
	}
	if _, _, err := l.GrantCredits("mint-player", ledger.PlayerAvailableAccount("player-1"), "init-player", initialCredits); err != nil {
		t.Fatal(err)
	}
	wal := wallet.NewLedgerAdapter(l)
	store, err := engine.NewRoundStore("", false)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}
	rngProv := rng.NewCryptoProvider()
	commit, err := rngProv.CreateSeedPair("sess-1", nil)
	if err != nil {
		t.Fatal(err)
	}
	eng, err := engine.NewEngine(rngProv, reg, wal, store, auditLog)
	if err != nil {
		t.Fatal(err)
	}
	return eng, rngProv, reg, l, store, auditLog, commit.SeedID
}

// 1. Repetição indevida de nonces
func TestAdversarial_NonceUniquenessAndReplayRejection(t *testing.T) {
	_, rngProv, _, _, _, _, seedID := setupTestEnv(t, 100_000)

	alloc1, err := rngProv.AllocateRoundStream("sess-1", seedID)
	if err != nil || alloc1.Nonce != 1 {
		t.Fatalf("expected nonce 1, got %+v err=%v", alloc1, err)
	}
	if _, err := rngProv.ClaimSpecificNonce("sess-1", seedID, 1); !errors.Is(err, rng.ErrNonceAlreadyUsed) {
		t.Fatalf("expected ErrNonceAlreadyUsed on replay nonce 1, got %v", err)
	}
	if _, err := rngProv.ClaimSpecificNonce("sess-1", seedID, 0); !errors.Is(err, rng.ErrNonceAlreadyUsed) {
		t.Fatalf("expected ErrNonceAlreadyUsed on nonce 0, got %v", err)
	}

	// Concorrência no mesmo seedID
	const n = 200
	var wg sync.WaitGroup
	wg.Add(n)
	nonces := make(chan uint64, n)
	for i := 0; i < n; i++ {
		go func() {
			defer wg.Done()
			a, err := rngProv.AllocateRoundStream("sess-1", seedID)
			if err != nil {
				t.Errorf("unexpected error: %v", err)
				return
			}
			nonces <- a.Nonce
		}()
	}
	wg.Wait()
	close(nonces)

	seen := map[uint64]bool{1: true}
	for nc := range nonces {
		if seen[nc] {
			t.Fatalf("duplicate nonce under concurrency: %d", nc)
		}
		seen[nc] = true
	}
}

// 2. Reutilização de sementes e exposição antes da rotação
func TestAdversarial_SeedReuseAndRetiredSeedRejection(t *testing.T) {
	eng, rngProv, _, l, _, _, seedID := setupTestEnv(t, 10_000)

	if _, err := rngProv.GetRevealedServerSeed(seedID); !errors.Is(err, rng.ErrSeedNotRevealed) {
		t.Fatalf("active seed must never reveal plaintext, got %v", err)
	}

	_, nextCommit, err := rngProv.RotateSeed("sess-1", seedID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if nextCommit.SeedID == seedID {
		t.Fatal("rotated seed must produce distinct seedID")
	}

	// Tentativa de jogar usando semente aposentada deve falhar sem cobrar saldo
	_, err = eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "retired-seed-round",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       seedID,
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, rng.ErrSeedRetired) {
		t.Fatalf("expected ErrSeedRetired, got %v", err)
	}
	avail, reserved := l.Balance("player-1")
	if avail != 10_000 || reserved != 0 {
		t.Fatalf("balance must be untouched after cancelled round: avail=%d res=%d", avail, reserved)
	}
}

// 3. Manipulação de parâmetros pelo frontend
func TestAdversarial_FrontendParameterManipulation(t *testing.T) {
	eng, _, _, l, _, _, seedID := setupTestEnv(t, 10_000)
	ctx := context.Background()

	cases := []struct {
		name string
		req  engine.PlayRequest
	}{
		{"negative_stake", engine.PlayRequest{RoundID: "bad-1", SessionID: "s", PlayerID: "player-1", ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: seedID, Stake: -500, BetParams: map[string]any{"choice": "CARA"}}},
		{"non_multiple_stake", engine.PlayRequest{RoundID: "bad-2", SessionID: "s", PlayerID: "player-1", ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 150, BetParams: map[string]any{"choice": "CARA"}}},
		{"forged_rtp_field", engine.PlayRequest{RoundID: "bad-3", SessionID: "s", PlayerID: "player-1", ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 500, BetParams: map[string]any{"choice": "CARA", "rtp": 1.50}}},
		{"forged_outcome_field", engine.PlayRequest{RoundID: "bad-4", SessionID: "s", PlayerID: "player-1", ModelID: "slots_3x1", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 500, BetParams: map[string]any{"outcome": "TRIPLE_SEVEN", "multiplier": 800}}},
		{"invalid_dice_target", engine.PlayRequest{RoundID: "bad-5", SessionID: "s", PlayerID: "player-1", ModelID: "dice", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 500, BetParams: map[string]any{"mode": "EXACT", "target": 99}}},
		{"invalid_roulette_number", engine.PlayRequest{RoundID: "bad-6", SessionID: "s", PlayerID: "player-1", ModelID: "roulette_eu", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 500, BetParams: map[string]any{"mode": "STRAIGHT", "number": -1}}},
		{"invalid_coin_choice", engine.PlayRequest{RoundID: "bad-7", SessionID: "s", PlayerID: "player-1", ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: seedID, Stake: 500, BetParams: map[string]any{"choice": "BOTH"}}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := eng.PlayRound(ctx, tc.req); err == nil {
				t.Fatalf("expected manipulated request %s to be rejected", tc.name)
			}
		})
	}
	avail, reserved := l.Balance("player-1")
	if avail != 10_000 || reserved != 0 {
		t.Fatalf("rejected frontend attacks must never touch balance: avail=%d res=%d", avail, reserved)
	}
}

// 4. Alteração de resultados persistidos (WAL + AuditLog + Verifier)
func TestAdversarial_TamperedPersistedOutcomeDetection(t *testing.T) {
	tmpDir := t.TempDir()
	walPath := filepath.Join(tmpDir, "rounds.wal.jsonl")
	auditPath := filepath.Join(tmpDir, "audit.jsonl")

	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 10_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("player-1"), "init", 10_000)
	store, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger(auditPath)
	if err != nil {
		t.Fatal(err)
	}
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("sess-tamper", nil)
	eng, _ := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)

	rec, err := eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "tamper-1",
		SessionID:    "sess-tamper",
		PlayerID:     "player-1",
		ModelID:      "dice",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        500,
		BetParams:    map[string]any{"mode": "EXACT", "target": 6},
	})
	if err != nil {
		t.Fatal(err)
	}

	// Tentativa de sobrescrever outcome em memória na RoundStore deve falhar
	forged := rec.Clone()
	forged.Payout = 999999
	forged.OutcomeIntegrityHash = engine.ComputeOutcomeIntegrityHash(forged)
	if err := store.Save(forged); !errors.Is(err, engine.ErrInvalidTransition) && !errors.Is(err, engine.ErrImmutableOutcome) {
		// Mesmo tentando transição para RECONCILIATION_REQUIRED ou mantendo SETTLED, deve bloquear alteração!
		t.Fatalf("expected immutable/transition rejection, got %v", err)
	}
	_ = store.Close()
	_ = auditLog.Close()

	// Adulterar arquivo WAL em disco deve ser detectado no reload
	walBytes, err := os.ReadFile(walPath)
	if err != nil {
		t.Fatal(err)
	}
	tamperedWAL := strings.Replace(string(walBytes), `"stake":500`, `"stake":999900`, 1)
	tamperedWALPath := filepath.Join(tmpDir, "rounds.tampered.jsonl")
	if err := os.WriteFile(tamperedWALPath, []byte(tamperedWAL), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := engine.NewRoundStore(tamperedWALPath, true); !errors.Is(err, engine.ErrTamperedRecord) {
		t.Fatalf("expected ErrTamperedRecord on tampered WAL stake, got %v", err)
	}

	tamperedOutcomeWAL := strings.ReplaceAll(string(walBytes), `"nonce":1`, `"nonce":99`)
	tamperedOutcomePath := filepath.Join(tmpDir, "rounds.tampered_outcome.jsonl")
	if err := os.WriteFile(tamperedOutcomePath, []byte(tamperedOutcomeWAL), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := engine.NewRoundStore(tamperedOutcomePath, true); !errors.Is(err, engine.ErrTamperedRecord) {
		t.Fatalf("expected ErrTamperedRecord on tampered WAL nonce, got %v", err)
	}

	// Adulterar arquivo de AuditLog deve quebrar VerifyFile
	auditBytes, err := os.ReadFile(auditPath)
	if err != nil {
		t.Fatal(err)
	}
	tamperedAudit := strings.Replace(string(auditBytes), `"player-1"`, `"attacker-1"`, 1)
	tamperedAuditPath := filepath.Join(tmpDir, "audit.tampered.jsonl")
	if err := os.WriteFile(tamperedAuditPath, []byte(tamperedAudit), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := audit.VerifyFile(tamperedAuditPath); !errors.Is(err, audit.ErrChainTampered) {
		t.Fatalf("expected ErrChainTampered on tampered audit file, got %v", err)
	}

	// Verifier deve detectar se payout esperado for adulterado
	revealed, _, _ := rngProv.RotateSeed("sess-tamper", commit.SeedID, nil)
	rep := verifier.Verify(reg, verifier.VerifyInput{
		ServerSeedHex:          revealed,
		ExpectedServerSeedHash: rec.ServerSeedHash,
		ClientSeed:             rec.ClientSeed,
		Nonce:                  rec.Nonce,
		ModelID:                rec.ModelID,
		ModelVersion:           rec.ModelVersion,
		ExpectedSpecDigest:     rec.ModelSpecDigest,
		Stake:                  rec.Stake,
		BetParams:              rec.BetParams,
		ExpectedOutcome:        *rec.Outcome,
		ExpectedPayout:         rec.Payout + 100,
	})
	if rep.Valid || rep.PayoutMatch {
		t.Fatalf("verifier must reject tampered payout: %+v", rep)
	}
}

// 5. Duplicação de rodadas (sequencial, conflitante e concorrente)
func TestAdversarial_DuplicateRoundSubmission(t *testing.T) {
	eng, _, _, l, _, _, seedID := setupTestEnv(t, 10_000)
	ctx := context.Background()

	req := engine.PlayRequest{
		RoundID:      "dup-round-1",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       seedID,
		Stake:        1000,
		BetParams:    map[string]any{"choice": "CARA"},
	}

	// Dispara 20 goroutines com o mesmo RoundID simultaneamente
	const workers = 20
	results := make([]*engine.RoundRecord, workers)
	errs := make([]error, workers)
	var wg sync.WaitGroup
	wg.Add(workers)
	for i := 0; i < workers; i++ {
		go func(idx int) {
			defer wg.Done()
			results[idx], errs[idx] = eng.PlayRound(ctx, req)
		}(i)
	}
	wg.Wait()

	for i := 0; i < workers; i++ {
		if errs[i] != nil {
			t.Fatalf("worker %d failed: %v", i, errs[i])
		}
		if results[i].Nonce != results[0].Nonce || results[i].Payout != results[0].Payout {
			t.Fatalf("duplicate round returned divergent outcome/nonce")
		}
	}

	// Saldo deve refletir exatamente 1 rodada
	avail, reserved := l.Balance("player-1")
	expectedAvail := int64(10_000) - 1000 + results[0].Payout
	if avail != expectedAvail || reserved != 0 {
		t.Fatalf("duplicate round charged/paid multiple times: got avail=%d want=%d res=%d", avail, expectedAvail, reserved)
	}

	// Reenvio com parâmetros diferentes e mesmo RoundID deve dar conflito
	badReq := req
	badReq.Stake = 2000
	if _, err := eng.PlayRound(ctx, badReq); !errors.Is(err, engine.ErrDuplicateRoundConflict) {
		t.Fatalf("expected ErrDuplicateRoundConflict, got %v", err)
	}
}

// 6. Liquidação duplicada e invariante double-entry
func TestAdversarial_DuplicateSettlementIdempotency(t *testing.T) {
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 100_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("p1"), "init", 5_000)

	resID, _, err := l.Reserve("res:r1", "p1", "r1", 500)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 5; i++ {
		_, replayed, err := l.Settle("settle:r1", resID, "p1", "r1", 500, 1_500)
		if err != nil {
			t.Fatal(err)
		}
		if i > 0 && !replayed {
			t.Fatalf("iteration %d expected replayed=true", i)
		}
	}
	avail, reserved := l.Balance("p1")
	if avail != 6_000 || reserved != 0 {
		t.Fatalf("duplicate settle corrupted balance: avail=%d res=%d", avail, reserved)
	}
	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatal(err)
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
