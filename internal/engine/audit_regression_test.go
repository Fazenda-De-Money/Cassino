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

type audFailingCancelWallet struct {
	inner      wallet.Adapter
	failCancel bool
}

func (f *audFailingCancelWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	return f.inner.Reserve(ctx, req)
}
func (f *audFailingCancelWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	return f.inner.Settle(ctx, req)
}
func (f *audFailingCancelWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	if f.failCancel {
		return wallet.Receipt{}, errors.New("injected cancel network timeout")
	}
	return f.inner.CancelReserve(ctx, req)
}
func (f *audFailingCancelWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	return f.inner.GetReservation(ctx, reservationID)
}
func (f *audFailingCancelWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return f.inner.Balance(ctx, playerID)
}
func (f *audFailingCancelWallet) HealthCheck(ctx context.Context) error {
	return f.inner.HealthCheck(ctx)
}

func TestRegression_AUD002_CreatedCrashReleasesOrphanedReserveAndRetryReturnsError(t *testing.T) {
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 1_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("player-1"), "init", 5_000)

	fw := &audFailingCancelWallet{inner: wallet.NewLedgerAdapter(l)}
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("sess-1", nil)
	eng, _ := engine.NewEngine(rngProv, reg, fw, store, auditLog)
	ctx := context.Background()

	// Simula estado CREATED com reserva já feita no ledger antes de o WAL gravar RESERVED
	resRec, err := fw.Reserve(ctx, wallet.ReserveRequest{
		IdempotencyKey: "reserve:orphan-r1",
		PlayerID:       "player-1",
		RoundID:        "orphan-r1",
		Amount:         500,
	})
	if err != nil {
		t.Fatal(err)
	}
	_ = resRec
	digest := engine.ComputeParamsDigest("sess-1", "player-1", "coinflip", "v1.0.0", commit.SeedID, 500, map[string]any{"choice": "CARA"})
	if err := store.Save(&engine.RoundRecord{
		RoundID:      "orphan-r1",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
		ParamsDigest: digest,
		State:        engine.StateCreated,
		SeedID:       commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}

	// 1. Reenviar PlayRound em estado CREATED deve retornar ErrRoundInProgress (não nil!)
	if _, err := eng.PlayRound(ctx, engine.PlayRequest{
		RoundID:      "orphan-r1",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
	}); !errors.Is(err, engine.ErrRoundInProgress) {
		t.Fatalf("expected ErrRoundInProgress on in-flight CREATED retry, got %v", err)
	}

	// 2. Se CancelReserve falhar no recovery de CREATED, não pode marcar CANCELLED silenciosamente
	fw.failCancel = true
	repFail, err := eng.RecoverPendingRounds(ctx)
	if err != nil || repFail.ReconciliationPending != 1 || repFail.Cancelled != 0 {
		t.Fatalf("expected reconciliation pending on failed cancel, got rep=%+v err=%v", repFail, err)
	}
	recMid, _ := store.Get("orphan-r1")
	if recMid.State != engine.StateReconciliationRequired {
		t.Fatalf("expected state to escalate to RECONCILIATION_REQUIRED when cancel fails, got %s", recMid.State)
	}

	// 3. Quando CancelReserve volta a funcionar, recovery cancela e devolve os 500 créditos
	fw.failCancel = false
	repOK, err := eng.RecoverPendingRounds(ctx)
	if err != nil || repOK.Cancelled != 1 {
		t.Fatalf("expected cancelled=1 on recovery, got rep=%+v err=%v", repOK, err)
	}
	avail, reserved := l.Balance("player-1")
	if avail != 5_000 || reserved != 0 {
		t.Fatalf("expected orphaned reserve released back to 5000/0, got avail=%d res=%d", avail, reserved)
	}
}

func TestRegression_AUD003_EngineRejectsCrossSessionSeedWithoutTouchingBalance(t *testing.T) {
	eng, _, _, l, _, _, seedSess1 := setupTestEnv(t, 5_000)
	_, err := eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "cross-sess-1",
		SessionID:    "sess-attacker",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       seedSess1,
		Stake:        500,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, rng.ErrSeedSessionMismatch) {
		t.Fatalf("expected ErrSeedSessionMismatch, got %v", err)
	}
	avail, reserved := l.Balance("player-1")
	if avail != 5_000 || reserved != 0 {
		t.Fatalf("cross-session attack touched balance: avail=%d res=%d", avail, reserved)
	}
}

func TestRegression_AUD007_WALRejectsForgedSettledWithoutOutcomeAndNilEmptyBetParams(t *testing.T) {
	eng, _, _, _, store, _, seedID := setupTestEnv(t, 10_000)
	ctx := context.Background()

	// 1. Store deve rejeitar SETTLED sem outcome
	err := store.Save(&engine.RoundRecord{
		RoundID:      "forged-settled",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		Stake:        500,
		State:        engine.StateSettled,
		SeedID:       seedID,
		Payout:       999900,
	})
	if !errors.Is(err, engine.ErrTamperedRecord) {
		t.Fatalf("expected ErrTamperedRecord for forged SETTLED without outcome, got %v", err)
	}

	// 2. BetParams nil vs map[string]any{} devem ser normalizados igualmente para slots_3x1
	r1, err := eng.PlayRound(ctx, engine.PlayRequest{
		RoundID:      "nil-params-1",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "slots_3x1",
		ModelVersion: "v1.0.0",
		SeedID:       seedID,
		Stake:        500,
		BetParams:    nil,
	})
	if err != nil {
		t.Fatal(err)
	}
	r2, err := eng.PlayRound(ctx, engine.PlayRequest{
		RoundID:      "nil-params-1",
		SessionID:    "sess-1",
		PlayerID:     "player-1",
		ModelID:      "slots_3x1",
		ModelVersion: "v1.0.0",
		SeedID:       seedID,
		Stake:        500,
		BetParams:    map[string]any{},
	})
	if err != nil || r2.Nonce != r1.Nonce {
		t.Fatalf("expected idempotent match between nil and empty BetParams, got r2=%+v err=%v", r2, err)
	}
	_ = filepath.Join("", "")
}
