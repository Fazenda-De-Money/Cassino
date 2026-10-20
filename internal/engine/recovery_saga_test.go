package engine_test

import (
	"context"
	"errors"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

type sagaRemoteStubWallet struct {
	inner            wallet.Adapter
	overrideResInfo  map[string]wallet.ReservationInfo
	getResErr        error
	cancelCalled     int
}

func (s *sagaRemoteStubWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	return s.inner.Reserve(ctx, req)
}
func (s *sagaRemoteStubWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	return s.inner.Settle(ctx, req)
}
func (s *sagaRemoteStubWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	s.cancelCalled++
	return s.inner.CancelReserve(ctx, req)
}
func (s *sagaRemoteStubWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	if s.getResErr != nil {
		return wallet.ReservationInfo{}, s.getResErr
	}
	if info, ok := s.overrideResInfo[reservationID]; ok {
		return info, nil
	}
	return s.inner.GetReservation(ctx, reservationID)
}
func (s *sagaRemoteStubWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return s.inner.Balance(ctx, playerID)
}
func (s *sagaRemoteStubWallet) HealthCheck(ctx context.Context) error {
	return s.inner.HealthCheck(ctx)
}

func TestRecoverySaga_RemoteStateInspectionAndOutcomeImmutability(t *testing.T) {
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 1_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("player-1"), "init", 10_000)

	stub := &sagaRemoteStubWallet{
		inner:           wallet.NewLedgerAdapter(l),
		overrideResInfo: make(map[string]wallet.ReservationInfo),
	}
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("sess-saga", nil)
	eng, _ := engine.NewEngine(rngProv, reg, stub, store, auditLog)
	ctx := context.Background()

	// 1. RESERVED com reserva já RELEASED remotamente -> fecha como CANCELLED sem chamar CancelReserve
	stub.overrideResInfo["res_rel"] = wallet.ReservationInfo{ID: "res_rel", Status: wallet.ReservationReleased}
	if err := store.Save(&engine.RoundRecord{
		RoundID: "saga-released", SessionID: "sess-saga", PlayerID: "player-1",
		ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 500,
		State: engine.StateReserved, ReservationID: "res_rel", SeedID: commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}

	// 2. RESERVED com reserva CAPTURED sem outcome -> escala para RECONCILIATION_REQUIRED
	stub.overrideResInfo["res_cap_no_out"] = wallet.ReservationInfo{ID: "res_cap_no_out", Status: wallet.ReservationCaptured}
	if err := store.Save(&engine.RoundRecord{
		RoundID: "saga-captured-no-out", SessionID: "sess-saga", PlayerID: "player-1",
		ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 500,
		State: engine.StateReserved, ReservationID: "res_cap_no_out", SeedID: commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}

	// 3. OUTCOME_GENERATED com reserva EXPIRED remotamente -> NUNCA cancela resultado, fica RECONCILIATION_REQUIRED
	alloc, _ := rngProv.AllocateRoundStream("sess-saga", commit.SeedID)
	m, _ := reg.Get("coinflip", "v1.0.0")
	vp, _ := m.ValidateParams(map[string]any{"choice": "CARA"})
	out, _ := m.Evaluate(alloc.Stream, vp)
	outRec := &engine.RoundRecord{
		RoundID: "saga-expired-with-out", SessionID: "sess-saga", PlayerID: "player-1",
		ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 500,
		State: engine.StateOutcomeGenerated, ReservationID: "res_exp_out", SeedID: commit.SeedID,
		ServerSeedHash: alloc.ServerSeedHash, ClientSeed: alloc.ClientSeed, Nonce: alloc.Nonce,
		Outcome: &out, Payout: 0,
	}
	outRec.OutcomeIntegrityHash = engine.ComputeOutcomeIntegrityHash(outRec)
	if err := store.Save(outRec); err != nil {
		t.Fatal(err)
	}
	stub.overrideResInfo["res_exp_out"] = wallet.ReservationInfo{ID: "res_exp_out", Status: wallet.ReservationExpired}

	rep, err := eng.RecoverPendingRounds(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Inspected != 3 || rep.Cancelled != 1 || rep.ReconciliationPending != 2 || stub.cancelCalled != 0 {
		t.Fatalf("unexpected saga recovery report: %+v cancelCalled=%d", rep, stub.cancelCalled)
	}

	// Confirma que uma rodada com Outcome != nil nunca pode ser cancelada na RoundStore
	cancelAttempt := outRec.Clone()
	cancelAttempt.State = engine.StateCancelled
	if err := store.Save(cancelAttempt); !errors.Is(err, engine.ErrImmutableOutcome) {
		t.Fatalf("expected ErrImmutableOutcome when attempting to cancel round with outcome, got %v", err)
	}

	snap := eng.RecoveryStatus()
	if snap.ReconciliationRequiredCount != 2 || snap.PendingCount != 2 {
		t.Fatalf("unexpected recovery snapshot: %+v", snap)
	}
}
