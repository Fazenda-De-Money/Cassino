package ledger_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
)

func TestAuditRegressions_Ledger(t *testing.T) {
	env, svc := setupService(t, 32)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "reg-p1", 1000)
	p2 := createAndFundPlayer(t, svc, "reg-p2", 200)
	mint, err := svc.GetWalletByOwner(ctx, ledger.SystemMintOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	// AUDIT-001: Reserve a partir de conta debit-normal (ASSET system:mint) deve falhar;
	// mesmo para conta credit-normal de sistema (house) só admin pode reservar se permitida, mas mint é sempre proibido.
	t.Run("AUDIT-001_rejects_debit_normal_or_mint_reservation_source", func(t *testing.T) {
		_, err := svc.Reserve(ctx, ledger.ReserveRequest{
			SourceWalletID:      mint.ID,
			DestinationWalletID: p1.ID,
			Amount:              100,
			ReferenceID:         "audit-001-mint",
			TTLSeconds:          60,
			IdempotencyKey:      "audit-001-k1",
			Actor:               ledger.Actor{Type: "admin", ID: "auditor"},
		})
		if !errors.Is(err, domain.ErrSystemAccountForbidden) {
			t.Fatalf("expected ErrSystemAccountForbidden for mint reserve, got %v", err)
		}
	})

	// AUDIT-002: Não permitir estorno de transação que já é REVERSAL (reversing a reversal).
	t.Run("AUDIT-002_blocks_reversing_a_reversal", func(t *testing.T) {
		tr, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     p2.ID,
			Amount:         100,
			ReferenceID:    "audit-002-orig",
			IdempotencyKey: "audit-002-orig-k",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil {
			t.Fatal(err)
		}
		rev, err := svc.ReverseTransaction(ctx, ledger.ReverseTransactionRequest{
			TransactionID:  tr.Value.ID,
			Reason:         "estorno legitimo",
			IdempotencyKey: "audit-002-rev-k",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := svc.ReverseTransaction(ctx, ledger.ReverseTransactionRequest{
			TransactionID:  rev.Value.ID,
			Reason:         "re-estorno proibido",
			IdempotencyKey: "audit-002-rev2-k",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrCannotReverseReversal) {
			t.Fatalf("expected ErrCannotReverseReversal, got %v", err)
		}
	})

	// AUDIT-003: Não permitir Transfer envolvendo system:mint nem drenagem de contas SYSTEM por atores não-admin.
	t.Run("AUDIT-003_blocks_system_mint_and_non_admin_system_drain", func(t *testing.T) {
		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   mint.ID,
			ToWalletID:     p1.ID,
			Amount:         500,
			ReferenceID:    "audit-003-mint-tr",
			IdempotencyKey: "audit-003-k1",
			Actor:          ledger.Actor{Type: "admin", ID: "auditor"},
		}); !errors.Is(err, domain.ErrSystemAccountForbidden) {
			t.Fatalf("expected ErrSystemAccountForbidden on mint transfer, got %v", err)
		}

		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   house.ID,
			ToWalletID:     p1.ID,
			Amount:         50,
			ReferenceID:    "audit-003-house-drain",
			IdempotencyKey: "audit-003-k2",
			Actor:          ledger.Actor{Type: "service", ID: "attacker"},
		}); !errors.Is(err, domain.ErrSystemAccountForbidden) {
			t.Fatalf("expected ErrSystemAccountForbidden on non-admin house debit, got %v", err)
		}
	})

	// AUDIT-007: Rejeitar TTL negativo/excessivo, chave de idempotência inválida e IN_PROGRESS sem reexecução.
	t.Run("AUDIT-007_validates_ttl_idempotency_key_and_in_progress", func(t *testing.T) {
		if _, err := svc.Reserve(ctx, ledger.ReserveRequest{
			SourceWalletID:      p1.ID,
			DestinationWalletID: house.ID,
			Amount:              10,
			ReferenceID:         "audit-007-ttl-neg",
			TTLSeconds:          -5,
			IdempotencyKey:      "audit-007-k1",
			Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("expected ErrInvalidInput for negative TTL, got %v", err)
		}

		if _, err := svc.Reserve(ctx, ledger.ReserveRequest{
			SourceWalletID:      p1.ID,
			DestinationWalletID: house.ID,
			Amount:              10,
			ReferenceID:         "audit-007-ttl-huge",
			TTLSeconds:          90000,
			IdempotencyKey:      "audit-007-k2",
			Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("expected ErrInvalidInput for TTL > 86400, got %v", err)
		}

		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     p2.ID,
			Amount:         10,
			ReferenceID:    "audit-007-ctrl",
			IdempotencyKey: "bad\nkey",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("expected ErrInvalidInput for control char in idempotency key, got %v", err)
		}

		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     p2.ID,
			Amount:         10,
			ReferenceID:    "audit-007-long",
			IdempotencyKey: strings.Repeat("x", 256),
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrInvalidInput) {
			t.Fatalf("expected ErrInvalidInput for >255 byte idempotency key, got %v", err)
		}

		// Simula chave travada em IN_PROGRESS e confirma que NÃO reexecuta fn.
		inProgReq := ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     p2.ID,
			Amount:         10,
			ReferenceID:    "audit-007-inprog",
			IdempotencyKey: "audit-007-inprog-key",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}
		canon := struct {
			FromWalletID any            `json:"from_wallet_id"`
			ToWalletID   any            `json:"to_wallet_id"`
			Amount       int64          `json:"amount"`
			Currency     string         `json:"currency"`
			ReferenceID  string         `json:"reference_id"`
			Description  string         `json:"description"`
			Metadata     map[string]any `json:"metadata"`
		}{p1.ID, p2.ID, 10, domain.DefaultCurrency, "audit-007-inprog", "", map[string]any{}}
		hash, err := domain.CanonicalRequestHash(canon)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := env.Pool.Exec(ctx, `
			INSERT INTO idempotency_keys (operation, key, request_hash, status)
			VALUES ('transfer', 'audit-007-inprog-key', $1, 'IN_PROGRESS')
		`, hash); err != nil {
			t.Fatal(err)
		}
		if _, err := svc.Transfer(ctx, inProgReq); !errors.Is(err, domain.ErrIdempotencyInProgress) {
			t.Fatalf("expected ErrIdempotencyInProgress, got %v", err)
		}
	})

	// AUDIT-008: CaptureReservation deve emitir ledger.transaction.posted além de wallet.reservation.captured.
	t.Run("AUDIT-008_capture_emits_ledger_transaction_posted", func(t *testing.T) {
		rRes, err := svc.Reserve(ctx, ledger.ReserveRequest{
			SourceWalletID:      p1.ID,
			DestinationWalletID: house.ID,
			Amount:              50,
			ReferenceID:         "audit-008-cap",
			TTLSeconds:          120,
			IdempotencyKey:      "audit-008-r-k",
			Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil {
			t.Fatal(err)
		}
		capRes, err := svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
			ReservationID:  rRes.Value.ID,
			IdempotencyKey: "audit-008-c-k",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil {
			t.Fatal(err)
		}
		var postedCount int
		if err := env.Pool.QueryRow(ctx, `
			SELECT COUNT(*) FROM outbox_events
			WHERE aggregate_type = 'ledger_transaction'
			  AND aggregate_id = $1
			  AND event_type = 'ledger.transaction.posted'
		`, capRes.Value.LedgerTransactionID).Scan(&postedCount); err != nil {
			t.Fatal(err)
		}
		if postedCount != 1 {
			t.Fatalf("expected 1 ledger.transaction.posted event for captured reservation, got %d", postedCount)
		}
	})

	// Reconciliação final deve continuar 100% íntegra.
	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "audit-regression"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("final reconciliation failed: %+v err=%v", rep, err)
	}
}
