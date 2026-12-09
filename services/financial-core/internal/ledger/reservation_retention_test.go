package ledger_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
)

func TestCaptureExpired_ReleasesBalanceAndTransitionsStatus(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "exp-cap-p1", 1000)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	res, err := svc.Reserve(ctx, ledger.ReserveRequest{
		SourceWalletID:      p1.ID,
		DestinationWalletID: house.ID,
		Amount:              300,
		ReferenceID:         "bet-late-1",
		TTLSeconds:          60,
		IdempotencyKey:      "res-late-1",
		Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("Reserve: %v", err)
	}

	// Força expiração da reserva no banco para simular captura tardia.
	if _, err := env.Pool.Exec(ctx, "UPDATE wallet_reservations SET expires_at = now() - interval '5 seconds' WHERE id = $1", res.Value.ID); err != nil {
		t.Fatal(err)
	}

	_, capErr := svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
		ReservationID:  res.Value.ID,
		IdempotencyKey: "cap-late-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if !errors.Is(capErr, domain.ErrReservationExpired) {
		t.Fatalf("expected ErrReservationExpired, got %v", capErr)
	}

	gotRes, err := svc.GetReservation(ctx, res.Value.ID)
	if err != nil || gotRes.Status != "EXPIRED" {
		t.Fatalf("expected reservation status EXPIRED, got %+v err=%v", gotRes, err)
	}
	wAfter, err := svc.GetWallet(ctx, p1.ID)
	if err != nil || wAfter.AvailableBalance != 1000 || wAfter.ReservedBalance != 0 {
		t.Fatalf("expected available=1000 reserved=0 after formal expiry, got %+v err=%v", wAfter, err)
	}

	outboxEvents, err := svc.ListOutboxEvents(ctx, 20)
	if err != nil {
		t.Fatal(err)
	}
	foundExpiredEvent := false
	for _, evt := range outboxEvents {
		if evt.EventType == "wallet.reservation.expired" && evt.AggregateID == res.Value.ID {
			foundExpiredEvent = true
			break
		}
	}
	if !foundExpiredEvent {
		t.Fatalf("expected wallet.reservation.expired outbox event for %s", res.Value.ID)
	}

	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "exp-cap-check"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("reconciliation failed: %+v err=%v", rep, err)
	}
}

func TestPruneExpiredIdempotency_RespectsLimitAndPreservesImmutableTables(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "prune-p1", 1000)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	for i := 0; i < 4; i++ {
		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     house.ID,
			Amount:         10,
			ReferenceID:    fmt.Sprintf("prune-ref-%d", i),
			IdempotencyKey: fmt.Sprintf("prune-k-%d", i),
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); err != nil {
			t.Fatal(err)
		}
	}

	// Expira 3 chaves no banco e mantém a 4a (e as de criação/grant) válidas.
	if _, err := env.Pool.Exec(ctx, `
		UPDATE idempotency_keys
		SET expires_at = now() - interval '1 hour'
		WHERE operation = 'transfer' AND key IN ('prune-k-0', 'prune-k-1', 'prune-k-2')
	`); err != nil {
		t.Fatal(err)
	}

	var txBefore, entriesBefore, auditBefore, outboxBefore int64
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM ledger_transactions").Scan(&txBefore)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM ledger_entries").Scan(&entriesBefore)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM audit_events").Scan(&auditBefore)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM outbox_events").Scan(&outboxBefore)

	pruned1, err := svc.PruneExpiredIdempotencyKeys(ctx, 2)
	if err != nil || pruned1 != 2 {
		t.Fatalf("expected pruned=2 (limited), got %d err=%v", pruned1, err)
	}
	pruned2, err := svc.PruneExpiredIdempotencyKeys(ctx, 10)
	if err != nil || pruned2 != 1 {
		t.Fatalf("expected remaining pruned=1, got %d err=%v", pruned2, err)
	}

	var alive int64
	if err := env.Pool.QueryRow(ctx, "SELECT count(*) FROM idempotency_keys WHERE operation = 'transfer' AND key = 'prune-k-3'").Scan(&alive); err != nil || alive != 1 {
		t.Fatalf("expected unexpired key prune-k-3 preserved, got count=%d err=%v", alive, err)
	}

	var txAfter, entriesAfter, auditAfter, outboxAfter int64
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM ledger_transactions").Scan(&txAfter)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM ledger_entries").Scan(&entriesAfter)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM audit_events").Scan(&auditAfter)
	_ = env.Pool.QueryRow(ctx, "SELECT count(*) FROM outbox_events").Scan(&outboxAfter)
	if txAfter != txBefore || entriesAfter != entriesBefore || auditAfter != auditBefore || outboxAfter != outboxBefore {
		t.Fatalf("immutable ledger/outbox/audit tables mutated during idempotency prune")
	}
}
