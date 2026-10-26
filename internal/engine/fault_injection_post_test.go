package engine_test

import (
	"context"
	"errors"
	"testing"

	"core-zero/internal/engine"
	"core-zero/internal/model"
	"core-zero/internal/wallet"
)

func seedOutcomeGeneratedRecord(t *testing.T, h *fiDiskHarness, roundID string, stake int64) *engine.RoundRecord {
	t.Helper()
	res, err := h.wal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:" + roundID, PlayerID: "player-fi", RoundID: roundID, Amount: stake,
	})
	if err != nil {
		t.Fatal(err)
	}
	alloc, err := h.rngProv.AllocateRoundStream("sess-fi", h.seedID)
	if err != nil {
		t.Fatal(err)
	}
	m, _ := h.reg.Get("coinflip", "v1.0.0")
	_, _, specDigest := m.Identity()
	vp, _ := m.ValidateParams(map[string]any{"choice": "CARA"})
	out, err := m.Evaluate(alloc.Stream, vp)
	if err != nil {
		t.Fatal(err)
	}
	payout, err := model.ComputePayout(stake, out.MultiplierNum, out.MultiplierDen)
	if err != nil {
		t.Fatal(err)
	}
	rec := &engine.RoundRecord{
		RoundID: roundID, SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", ModelSpecDigest: specDigest,
		Stake: stake, BetParams: map[string]any{"choice": "CARA"},
		ParamsDigest:   engine.ComputeParamsDigest("sess-fi", "player-fi", "coinflip", "v1.0.0", h.seedID, stake, map[string]any{"choice": "CARA"}),
		State:          engine.StateOutcomeGenerated,
		ReservationID:  res.ReservationID,
		SeedID:         h.seedID,
		ServerSeedHash: alloc.ServerSeedHash,
		ClientSeed:     alloc.ClientSeed,
		Nonce:          alloc.Nonce,
		Outcome:        &out,
		Payout:         payout,
	}
	rec.OutcomeIntegrityHash = engine.ComputeOutcomeIntegrityHash(rec)
	if err := h.store.Save(rec); err != nil {
		t.Fatal(err)
	}
	return rec
}

// Cenário F: crash após OUTCOME_GENERATED no WAL antes de Settle -> restart completo liquida resultado exato sem re-sorteio
func TestFaultInjection_ScenarioF_CrashAfterOutcomeWALBeforeSettleRestart(t *testing.T) {
	h := newFIDiskHarness(t)
	persisted := seedOutcomeGeneratedRecord(t, h, "fi-f-1", 2_500)
	h.closeEngine()

	// Simula restart do processo reabrindo SeedWALStore, RoundStore e AuditLogger
	h.openEngine(t)
	defer h.closeEngine()

	rep, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep.Settled != 1 {
		t.Fatalf("expected Settled=1 after restart, got rep=%+v err=%v", rep, err)
	}
	after, ok := h.eng.GetRound("fi-f-1")
	if !ok || after.State != engine.StateSettled {
		t.Fatalf("expected SETTLED round, got %+v", after)
	}
	if after.Nonce != persisted.Nonce || after.Payout != persisted.Payout || after.OutcomeIntegrityHash != persisted.OutcomeIntegrityHash {
		t.Fatalf("outcome/nonce altered across recovery! before=%+v after=%+v", persisted, after)
	}
	h.assertConserved(t)
}

// Cenário G: erro transiente durante Settle -> RECONCILIATION_REQUIRED -> próximo recovery liquida mesmo resultado
func TestFaultInjection_ScenarioG_TransientSettleFailure(t *testing.T) {
	h := newFIDiskHarness(t)
	defer h.closeEngine()
	h.wal.settlePreErr = wallet.ErrRemoteUnavailable

	rec, err := h.eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID: "fi-g-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
		Stake: 1_500, BetParams: map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, engine.ErrSettlementFail) || rec.State != engine.StateReconciliationRequired {
		t.Fatalf("expected ErrSettlementFail & RECONCILIATION_REQUIRED, got rec=%+v err=%v", rec, err)
	}
	savedNonce := rec.Nonce
	savedHash := rec.OutcomeIntegrityHash
	savedPayout := rec.Payout

	h.wal.settlePreErr = nil
	rep, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep.Settled != 1 {
		t.Fatalf("expected Settled=1, got rep=%+v err=%v", rep, err)
	}
	after, _ := h.eng.GetRound("fi-g-1")
	if after.State != engine.StateSettled || after.Nonce != savedNonce || after.OutcomeIntegrityHash != savedHash || after.Payout != savedPayout {
		t.Fatalf("recovery mutated persisted outcome: %+v", after)
	}
	h.assertConserved(t)
}

// Cenário H: resposta perdida APÓS Settle remoto commitado -> replay idempotente sem duplo payout
func TestFaultInjection_ScenarioH_LostResponseAfterRemoteSettle(t *testing.T) {
	h := newFIDiskHarness(t)
	defer h.closeEngine()
	h.wal.settlePostErr = context.DeadlineExceeded

	rec, err := h.eng.PlayRound(context.Background(), engine.PlayRequest{
		RoundID: "fi-h-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: h.seedID,
		Stake: 2_000, BetParams: map[string]any{"choice": "CARA"},
	})
	if !errors.Is(err, engine.ErrSettlementFail) {
		t.Fatalf("expected ErrSettlementFail, got %v", err)
	}
	expectedFinal := 100_000 - rec.Stake + rec.Payout
	snapMid, _ := h.wal.Balance(context.Background(), "player-fi")
	if snapMid.Available != expectedFinal || snapMid.Reserved != 0 {
		t.Fatalf("remote settle didn't commit cleanly: snap=%+v want=%d", snapMid, expectedFinal)
	}

	// Recovery reexecuta Settle com mesma IdempotencyKey sem duplicar débito/crédito
	h.wal.settlePostErr = nil
	rep, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep.Settled != 1 {
		t.Fatalf("expected Settled=1 on idempotent replay, got rep=%+v err=%v", rep, err)
	}
	snapAfter, _ := h.wal.Balance(context.Background(), "player-fi")
	if snapAfter.Available != expectedFinal || snapAfter.Reserved != 0 {
		t.Fatalf("DUPLICATE PAYOUT OR CHARGE DETECTED! got %+v want %d", snapAfter, expectedFinal)
	}
	h.assertConserved(t)
}

// Cenário I: falha durante CancelReserve -> RECONCILIATION_REQUIRED (Outcome==nil) -> retry fecha como CANCELLED
func TestFaultInjection_ScenarioI_CancelFailureAndRecoveryRetry(t *testing.T) {
	h := newFIDiskHarness(t)
	defer h.closeEngine()
	res, _ := h.wal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:fi-i-1", PlayerID: "player-fi", RoundID: "fi-i-1", Amount: 3_000,
	})
	if err := h.store.Save(&engine.RoundRecord{
		RoundID: "fi-i-1", SessionID: "sess-fi", PlayerID: "player-fi",
		ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 3_000,
		State: engine.StateReserved, ReservationID: res.ReservationID, SeedID: h.seedID, ParamsDigest: "d-i1",
	}); err != nil {
		t.Fatal(err)
	}

	h.wal.cancelPreErr = wallet.ErrRemoteUnavailable
	rep1, _ := h.eng.RecoverPendingRounds(context.Background())
	if rep1.ReconciliationPending != 1 {
		t.Fatalf("expected ReconciliationPending=1 on cancel failure, got %+v", rep1)
	}
	mid, _ := h.eng.GetRound("fi-i-1")
	if mid.State != engine.StateReconciliationRequired {
		t.Fatalf("expected RECONCILIATION_REQUIRED, got %s", mid.State)
	}

	h.wal.cancelPreErr = nil
	rep2, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep2.Cancelled != 1 {
		t.Fatalf("expected retry cancel=1, got rep=%+v err=%v", rep2, err)
	}
	snap, _ := h.wal.Balance(context.Background(), "player-fi")
	if snap.Available != 100_000 || snap.Reserved != 0 {
		t.Fatalf("expected full funds restored, got %+v", snap)
	}
	h.assertConserved(t)
}

// Cenário J: falha durante o próprio RecoverPendingRounds seguido de restart e segundo recovery limpo
func TestFaultInjection_ScenarioJ_FailureDuringRecoveryAndRestartRetry(t *testing.T) {
	h := newFIDiskHarness(t)
	persisted := seedOutcomeGeneratedRecord(t, h, "fi-j-1", 5_000)

	// Primeira tentativa de recovery falha tanto no GetReservation quanto no Settle
	h.wal.getReservationErr = wallet.ErrRemoteUnavailable
	h.wal.settlePreErr = wallet.ErrRemoteUnavailable
	rep1, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep1.ReconciliationPending != 1 {
		t.Fatalf("expected ReconciliationPending=1 on recovery failure, got rep=%+v err=%v", rep1, err)
	}

	// Restart completo com armazenamento WAL reaberto e Financial Core saudável
	h.closeEngine()
	h.wal.getReservationErr = nil
	h.wal.settlePreErr = nil
	h.openEngine(t)
	defer h.closeEngine()

	rep2, err := h.eng.RecoverPendingRounds(context.Background())
	if err != nil || rep2.Settled != 1 {
		t.Fatalf("expected clean settle=1 after restart recovery, got rep=%+v err=%v", rep2, err)
	}
	after, _ := h.eng.GetRound("fi-j-1")
	if after.State != engine.StateSettled || after.Nonce != persisted.Nonce || after.Payout != persisted.Payout {
		t.Fatalf("recovered state mismatch: %+v", after)
	}
	h.assertConserved(t)
}
