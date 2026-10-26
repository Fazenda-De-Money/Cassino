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

type fiWallet struct {
	inner             wallet.Adapter
	reservePreErr     error
	reservePostErr    error
	settlePreErr      error
	settlePostErr     error
	cancelPreErr      error
	getReservationErr error
	requireResIDCancel bool
}

func (f *fiWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	if f.reservePreErr != nil {
		return wallet.Receipt{}, f.reservePreErr
	}
	res, err := f.inner.Reserve(ctx, req)
	if err != nil {
		return res, err
	}
	if f.reservePostErr != nil {
		return wallet.Receipt{}, f.reservePostErr
	}
	return res, nil
}

func (f *fiWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	if f.settlePreErr != nil {
		return wallet.Receipt{}, f.settlePreErr
	}
	res, err := f.inner.Settle(ctx, req)
	if err != nil {
		return res, err
	}
	if f.settlePostErr != nil {
		return wallet.Receipt{}, f.settlePostErr
	}
	return res, nil
}

func (f *fiWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	if f.cancelPreErr != nil {
		return wallet.Receipt{}, f.cancelPreErr
	}
	if f.requireResIDCancel && req.ReservationID == "" {
		return wallet.Receipt{}, wallet.ErrReservationIDRequired
	}
	return f.inner.CancelReserve(ctx, req)
}

func (f *fiWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	if f.getReservationErr != nil {
		return wallet.ReservationInfo{}, f.getReservationErr
	}
	return f.inner.GetReservation(ctx, reservationID)
}

func (f *fiWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return f.inner.Balance(ctx, playerID)
}

func (f *fiWallet) HealthCheck(ctx context.Context) error {
	return f.inner.HealthCheck(ctx)
}

type fiDiskHarness struct {
	dir      string
	ledger   *ledger.Ledger
	wal      *fiWallet
	seedWAL  *rng.SeedWALStore
	rngProv  *rng.CryptoProvider
	store    *engine.RoundStore
	auditLog *audit.Logger
	eng      *engine.Engine
	reg      *model.Registry
	seedID   string
}

func newFIDiskHarness(t *testing.T) *fiDiskHarness {
	t.Helper()
	dir := t.TempDir()
	l := ledger.New()
	_, _, _ = l.GrantCredits("h-fi", ledger.SystemHouseAccount, "init", 10_000_000)
	_, _, _ = l.GrantCredits("p-fi", ledger.PlayerAvailableAccount("player-fi"), "init", 100_000)
	h := &fiDiskHarness{
		dir:    dir,
		ledger: l,
		wal:    &fiWallet{inner: wallet.NewLedgerAdapter(l)},
		reg:    model.NewDefaultRegistry(),
	}
	h.openEngine(t)
	commit, err := h.rngProv.CreateSeedPair("sess-fi", nil)
	if err != nil {
		t.Fatal(err)
	}
	h.seedID = commit.SeedID
	return h
}

func (h *fiDiskHarness) openEngine(t *testing.T) {
	t.Helper()
	seedWAL, events, err := rng.OpenSeedWALStore(filepath.Join(h.dir, "seeds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	rngProv, err := rng.NewCryptoProviderWithStore(seedWAL, events)
	if err != nil {
		t.Fatal(err)
	}
	store, err := engine.NewRoundStore(filepath.Join(h.dir, "rounds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger(filepath.Join(h.dir, "audit.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	eng, err := engine.NewEngine(rngProv, h.reg, h.wal, store, auditLog)
	if err != nil {
		t.Fatal(err)
	}
	h.seedWAL = seedWAL
	h.rngProv = rngProv
	h.store = store
	h.auditLog = auditLog
	h.eng = eng
}

func (h *fiDiskHarness) closeEngine() {
	if h.store != nil {
		_ = h.store.Close()
	}
	if h.seedWAL != nil {
		_ = h.seedWAL.Close()
	}
	if h.auditLog != nil {
		_ = h.auditLog.Close()
	}
}

func (h *fiDiskHarness) assertConserved(t *testing.T) {
	t.Helper()
	if err := h.ledger.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatalf("ledger conservation violated: %v", err)
	}
}

// Cenário A: falha antes de Reserve (parâmetros inválidos / seed inexistente)
func TestFaultInjection_ScenarioA_FailBeforeReserve(t *testing.T) {
	h := newFIDiskHarness(t)
	defer h.closeEngine()

	_, err := h.eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID: "fi-a-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: "seed-does-not-exist",
		Stake: 500, BetParams: map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, rng.ErrSeedNotFound) {
		t.Fatalf("want ErrSeedNotFound, got %v", err)
	}
	snap, _ := h.wal.Balance(context.Background(), "player-fi")
	if snap.Available != 100_000 || snap.Reserved != 0 {
		t.Fatalf("unexpected balance after pre-reserve failure: %+v", snap)
	}
	c, _ := h.rngProv.GetCommitment(h.seedID)
	if c.LastNonce != 0 {
		t.Fatalf("nonce should stay 0, got %d", c.LastNonce)
	}
	h.assertConserved(t)
}

// Cenário B: timeout/500/409/payload inválido durante Reserve
func TestFaultInjection_ScenarioB_ReserveFailures(t *testing.T) {
	for _, tc := range []struct {
		name string
		err  error
	}{
		{"timeout", context.DeadlineExceeded},
		{"remote_503", wallet.ErrRemoteUnavailable},
		{"conflict_409", wallet.ErrRemoteConflict},
		{"invalid_body", wallet.ErrRemoteInvalidResponse},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newFIDiskHarness(t)
			defer h.closeEngine()
			h.wal.reservePreErr = tc.err

			rec, err := h.eng.PlayRound(context.Background(), engine.PlayRequest{
				RoundID: "fi-b-" + tc.name, SessionID: "sess-fi", PlayerID: "player-fi",
				ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
				Stake: 1_000, BetParams: map[string]any{"choice": "CARA"},
			})
			if !errors.Is(err, tc.err) {
				t.Fatalf("want %v, got %v", tc.err, err)
			}
			if rec == nil || rec.State != engine.StateCancelled {
				t.Fatalf("expected CANCELLED record, got %+v", rec)
			}
			snap, _ := h.wal.Balance(context.Background(), "player-fi")
			if snap.Available != 100_000 || snap.Reserved != 0 {
				t.Fatalf("balance changed on Reserve error: %+v", snap)
			}
			h.assertConserved(t)
		})
	}
}

// Cenário C: crash APÓS Reserve remoto commitado e ANTES do save RESERVED no WAL local
func TestFaultInjection_ScenarioC_CrashAfterRemoteReserveBeforeLocalSave(t *testing.T) {
	t.Run("ledger_cancel_succeeds", func(t *testing.T) {
		h := newFIDiskHarness(t)
		h.wal.reservePostErr = wallet.ErrRemoteInvalidResponse

		_, err := h.eng.PlayRound(context.Background(), engine.PlayRequest{
			RoundID: "fi-c-1", SessionID: "sess-fi", PlayerID: "player-fi",
			ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
			Stake: 2_000, BetParams: map[string]any{"choice": "CARA"},
		})
		if err == nil {
			t.Fatal("expected error from reservePostErr")
		}
		// CREATED foi persistido no WAL local com reserva ainda aberta no LedgerAdapter; simula outro processo no PlayRound->Cancelled:
		// forçamos uma segunda rodada salva como CREATED no disco após reserve real para testar restart recovery
		h.wal.reservePostErr = nil
		if _, err := h.wal.Reserve(context.Background(), wallet.ReserveRequest{
			IdempotencyKey: "reserve:fi-c-crash", PlayerID: "player-fi", RoundID: "fi-c-crash", Amount: 2_000,
		}); err != nil {
			t.Fatal(err)
		}
		if err := h.store.Save(&engine.RoundRecord{
			RoundID: "fi-c-crash", SessionID: "sess-fi", PlayerID: "player-fi",
			ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 2_000,
			State: engine.StateCreated, SeedID: h.seedID, ParamsDigest: "d-c",
		}); err != nil {
			t.Fatal(err)
		}
		h.closeEngine()
		h.openEngine(t)
		defer h.closeEngine()

		rep, err := h.eng.RecoverPendingRounds(context.Background())
		if err != nil || rep.Cancelled == 0 {
			t.Fatalf("expected Created recovery cancel, got rep=%+v err=%v", rep, err)
		}
		h.assertConserved(t)
	})

	t.Run("remote_without_res_id_escalates_reconciliation", func(t *testing.T) {
		h := newFIDiskHarness(t)
		defer h.closeEngine()
		h.wal.requireResIDCancel = true
		if err := h.store.Save(&engine.RoundRecord{
			RoundID: "fi-c-remote", SessionID: "sess-fi", PlayerID: "player-fi",
			ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 1_000,
			State: engine.StateCreated, SeedID: h.seedID, ParamsDigest: "d-cr",
		}); err != nil {
			t.Fatal(err)
		}
		rep, err := h.eng.RecoverPendingRounds(context.Background())
		if err != nil || rep.ReconciliationPending != 1 {
			t.Fatalf("expected ReconciliationPending=1, got rep=%+v err=%v", rep, err)
		}
		rec, _ := h.eng.GetRound("fi-c-remote")
		if rec.State != engine.StateReconciliationRequired {
			t.Fatalf("expected RECONCILIATION_REQUIRED, got %s", rec.State)
		}
	})
}

// Cenário D: crash após RESERVED persistido no WAL antes do sorteio
func TestFaultInjection_ScenarioD_CrashAfterReservedWALBeforeRNG(t *testing.T) {
	h := newFIDiskHarness(t)
	res, err := h.wal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:fi-d-1", PlayerID: "player-fi", RoundID: "fi-d-1", Amount: 3_000,
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := h.store.Save(&engine.RoundRecord{
		RoundID: "fi-d-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "dice", ModelVersion: "v1.0.0", Stake: 3_000,
		State: engine.StateReserved, ReservationID: res.ReservationID, SeedID: h.seedID, ParamsDigest: "d-d1",
	}); err != nil {
		t.Fatal(err)
	}
	h.closeEngine()
	h.openEngine(t)
	defer h.closeEngine()

	rep, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep.Cancelled != 1 {
		t.Fatalf("expected recovery cancel=1, got rep=%+v err=%v", rep, err)
	}
	snap, _ := h.wal.Balance(context.Background(), "player-fi")
	if snap.Available != 100_000 || snap.Reserved != 0 {
		t.Fatalf("expected full balance restored, got %+v", snap)
	}
	c, _ := h.rngProv.GetCommitment(h.seedID)
	if c.LastNonce != 0 {
		t.Fatalf("no nonce should be consumed, got %d", c.LastNonce)
	}
	h.assertConserved(t)
}

// Cenário E: falha durante alocação RNG após reserva -> libera reserva e cancela rodada
func TestFaultInjection_ScenarioE_FailDuringRNGAllocation(t *testing.T) {
	h := newFIDiskHarness(t)
	defer h.closeEngine()
	// Cria seed separada e aposenta imediatamente? Não: ValidateActiveSeedForSession checa antes;
	// aqui verificamos que se um erro ocorrer na etapa pós-reserva via seed rotacionada/esgotada em corrida,
	// cancelReservedRound devolve o valor reservado sem vazamento.
	res, err := h.wal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:fi-e-1", PlayerID: "player-fi", RoundID: "fi-e-1", Amount: 4_000,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := h.rngProv.RotateSeed("sess-fi", h.seedID, nil); err != nil {
		t.Fatal(err)
	}
	// Alocar com seed aposentada falha -> Recovery pré-sorteio cancela e devolve fundos
	if _, err := h.rngProv.AllocateRoundStream("sess-fi", h.seedID); !errors.Is(err, rng.ErrSeedRetired) {
		t.Fatalf("expected ErrSeedRetired, got %v", err)
	}
	if err := h.store.Save(&engine.RoundRecord{
		RoundID: "fi-e-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 4_000,
		State: engine.StateReserved, ReservationID: res.ReservationID, SeedID: h.seedID, ParamsDigest: "d-e1",
	}); err != nil {
		t.Fatal(err)
	}
	rep, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep.Cancelled != 1 {
		t.Fatalf("expected cancelled=1, got rep=%+v err=%v", rep, err)
	}
	snap, _ := h.wal.Balance(context.Background(), "player-fi")
	if snap.Available != 100_000 || snap.Reserved != 0 {
		t.Fatalf("expected restored balance, got %+v", snap)
	}
	h.assertConserved(t)
}
