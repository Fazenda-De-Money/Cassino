package engine_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func TestRestartRecoveryMatrix_A_Through_J(t *testing.T) {
	ctx := context.Background()

	// A & B: Encerramento abrupto + reinicialização preservando estado e sem re-sorteio
	t.Run("AB_AbruptShutdownAndRestartPreservesPersistedOutcome", func(t *testing.T) {
		h := newFIDiskHarness(t)
		persisted := seedOutcomeGeneratedRecord(t, h, "mat-ab-1", 1_000)
		// Não fecha audit/stores ordenadamente antes de simular novo processo abrindo o diretório
		h.closeEngine()
		h.openEngine(t)
		defer h.closeEngine()

		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("AB want settled=1, got rep=%+v err=%v", rep, err)
		}
		got, _ := h.eng.GetRound("mat-ab-1")
		if got.OutcomeIntegrityHash != persisted.OutcomeIntegrityHash || got.Nonce != persisted.Nonce {
			t.Fatalf("AB outcome changed across restart")
		}
		h.assertConserved(t)
	})

	// C: WAL parcialmente escrito (torn tail sem \n) em AMBOS SeedWAL e RoundWAL
	t.Run("C_TornTailTruncatedSafelyOnBothWALs", func(t *testing.T) {
		h := newFIDiskHarness(t)
		persisted := seedOutcomeGeneratedRecord(t, h, "mat-c-1", 1_000)
		h.closeEngine()

		for _, name := range []string{"seeds.wal.jsonl", "rounds.wal.jsonl"} {
			p := filepath.Join(h.dir, name)
			f, err := os.OpenFile(p, os.O_WRONLY|os.O_APPEND, 0o600)
			if err != nil {
				t.Fatal(err)
			}
			_, _ = f.WriteString(`{"seq":999,"checksum":"partial-tail`)
			_ = f.Close()
		}

		h.openEngine(t)
		defer h.closeEngine()
		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("C want settled=1 after torn tail, got rep=%+v err=%v", rep, err)
		}
		got, _ := h.eng.GetRound("mat-c-1")
		if got.Nonce != persisted.Nonce {
			t.Fatalf("C nonce changed")
		}
		h.assertConserved(t)
	})

	// D: WAL corrompido no meio falha fechado
	t.Run("D_MidFileCorruptedWALFailsClosed", func(t *testing.T) {
		h := newFIDiskHarness(t)
		_ = seedOutcomeGeneratedRecord(t, h, "mat-d-1", 1_000)
		h.closeEngine()

		rPath := filepath.Join(h.dir, "rounds.wal.jsonl")
		data, _ := os.ReadFile(rPath)
		data[5] = '{' // corrompe primeiro frame mantendo resto do arquivo
		_ = os.WriteFile(rPath, data, 0o600)

		if _, err := engine.NewRoundStore(rPath, true); !errors.Is(err, engine.ErrTamperedRecord) {
			t.Fatalf("D expected ErrTamperedRecord, got %v", err)
		}
	})

	// E: Falha simulada durante compactação (arquivo .tmp parcial órfão + WAL intacto)
	t.Run("E_FailureDuringCompactionRecoversStaleTmp", func(t *testing.T) {
		h := newFIDiskHarness(t)
		_ = seedOutcomeGeneratedRecord(t, h, "mat-e-1", 1_000)
		_ = os.WriteFile(filepath.Join(h.dir, "rounds.wal.jsonl.tmp"), []byte("unfinished-compact"), 0o600)
		_ = os.WriteFile(filepath.Join(h.dir, "seeds.wal.jsonl.tmp"), []byte("unfinished-seed-compact"), 0o600)
		h.closeEngine()

		h.openEngine(t)
		defer h.closeEngine()
		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("E expected clean settle=1, got rep=%+v err=%v", rep, err)
		}
		h.assertConserved(t)
	})

	// F: Financial Core indisponível não recorre a fallback e mantém RECONCILIATION_REQUIRED
	t.Run("F_FinancialCoreUnavailableNoSilentCorruption", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()
		_ = seedOutcomeGeneratedRecord(t, h, "mat-f-1", 1_000)
		h.wal.settlePreErr = wallet.ErrRemoteUnavailable

		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.ReconciliationPending != 1 {
			t.Fatalf("F want ReconciliationPending=1, got rep=%+v err=%v", rep, err)
		}
		got, _ := h.eng.GetRound("mat-f-1")
		if got.State != engine.StateReconciliationRequired {
			t.Fatalf("F want RECONCILIATION_REQUIRED, got %s", got.State)
		}
	})

	// G: Resposta perdida após confirmação remota -> replay idempotente sem duplo payout
	t.Run("G_LostResponseAfterRemoteConfirmIdempotentSettle", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()
		h.wal.settlePostErr = context.DeadlineExceeded
		rec, _ := h.eng.PlayRound(ctx, engine.PlayRequest{
			RoundID: "mat-g-1", SessionID: "sess-fi", PlayerID: "player-fi",
			ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
			Stake: 1_000, BetParams: map[string]any{"choice": "CARA"},
		})
		h.wal.settlePostErr = nil
		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("G want settled=1, got rep=%+v err=%v", rep, err)
		}
		snap, _ := h.wal.Balance(ctx, "player-fi")
		if snap.Available != 100_000-rec.Stake+rec.Payout {
			t.Fatalf("G balance mismatch: %+v", snap)
		}
		h.assertConserved(t)
	})

	// H: Reserva já existente / replay idempotente vs conflito de round_id
	t.Run("H_ExistingReservationIdempotentAndConflictGuard", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()
		req := engine.PlayRequest{
			RoundID: "mat-h-1", SessionID: "sess-fi", PlayerID: "player-fi",
			ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
			Stake: 1_000, BetParams: map[string]any{"choice": "CARA"},
		}
		r1, err := h.eng.PlayRound(ctx, req)
		if err != nil {
			t.Fatal(err)
		}
		r2, err := h.eng.PlayRound(ctx, req)
		if err != nil || r2.OutcomeIntegrityHash != r1.OutcomeIntegrityHash {
			t.Fatalf("H idempotent replay failed: r2=%+v err=%v", r2, err)
		}
		conflict := req
		conflict.Stake = 2_000
		if _, err := h.eng.PlayRound(ctx, conflict); !errors.Is(err, engine.ErrDuplicateRoundConflict) {
			t.Fatalf("H expected ErrDuplicateRoundConflict, got %v", err)
		}
		h.assertConserved(t)
	})

	// I: Liquidação já confirmada remotamente (CAPTURED)
	t.Run("I_AlreadyConfirmedSettlementBehavior", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()
		rec := seedOutcomeGeneratedRecord(t, h, "mat-i-1", 1_000)
		// Pré-liquida no ledger remoto sem atualizar WAL local
		if _, err := h.wal.inner.Settle(ctx, wallet.SettleRequest{
			IdempotencyKey: "settle:mat-i-1", ReservationID: rec.ReservationID,
			PlayerID: "player-fi", RoundID: "mat-i-1", Stake: rec.Stake, Payout: rec.Payout,
		}); err != nil {
			t.Fatal(err)
		}
		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("I expected replay settle=1, got rep=%+v err=%v", rep, err)
		}
		h.assertConserved(t)
	})

	// J: Sessão expirada no SessionRegistry durante recuperação não bloqueia liquidação pendente
	t.Run("J_ExpiredSessionDuringRecoveryStillCompletes", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()

		sessReg := auth.NewSessionRegistry(100, 10*time.Millisecond)
		issued, err := sessReg.CreateSessionWithID("sess-fi", "player-fi", h.seedID)
		if err != nil {
			t.Fatal(err)
		}
		persisted := seedOutcomeGeneratedRecord(t, h, "mat-j-1", 2_000)

		time.Sleep(25 * time.Millisecond)
		if _, err := sessReg.Authenticate(issued.Session.SessionID, issued.SessionToken); !errors.Is(err, auth.ErrSessionExpired) {
			t.Fatalf("expected ErrSessionExpired, got %v", err)
		}

		// Recovery sistêmico liquida normalmente mesmo após sessão expirar no HTTP registry
		rep, err := h.eng.RecoverPendingRounds(ctx)
		if err != nil || rep.Settled != 1 {
			t.Fatalf("J expected settled=1 even with expired session, got rep=%+v err=%v", rep, err)
		}
		got, _ := h.eng.GetRound("mat-j-1")
		if got.State != engine.StateSettled || got.Nonce != persisted.Nonce {
			t.Fatalf("J unexpected post-recovery state: %+v", got)
		}
		_ = rng.ErrSeedRetired
		h.assertConserved(t)
	})
}
