package ledger_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/google/uuid"
)

func TestBatchTransfer_ACIDAndReconciliation(t *testing.T) {
	t.Run("concurrent_hot_wallet_partial_failure_replay_and_sync_commit", func(t *testing.T) {
		env, svc := setupService(t, 64)
		ctx := context.Background()

		var syncCommit string
		if err := env.Pool.QueryRow(ctx, "SHOW synchronous_commit").Scan(&syncCommit); err != nil {
			t.Fatal(err)
		}
		if syncCommit != "on" {
			t.Fatalf("expected synchronous_commit=on, got %q", syncCommit)
		}

		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      16,
			MaxWindow:         5 * time.Millisecond,
			MaxQueuePerWallet: 512,
			MaxLanes:          64,
			IdleTimeout:       100 * time.Millisecond,
		})
		t.Cleanup(func() { _ = svc.Close(context.Background()) })

		house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
		if err != nil {
			t.Fatal(err)
		}

		const players = 12
		wallets := make([]ledger.WalletDTO, players)
		for i := 0; i < players; i++ {
			bal := int64(500)
			if i%4 == 0 {
				bal = 50 // Vai falhar com ErrInsufficientFunds no mesmo batch dos pares válidos!
			}
			wallets[i] = createAndFundPlayer(t, svc, fmt.Sprintf("bt-player-%d", i), bal)
		}

		var wg sync.WaitGroup
		var okCount, insuffCount, otherErr int64
		idemKeys := make([]string, players)
		for i := 0; i < players; i++ {
			idemKeys[i] = fmt.Sprintf("bt-idem-%d-%s", i, uuid.NewString())
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				res, trErr := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   wallets[idx].ID,
					ToWalletID:     house.ID,
					Amount:         100,
					ReferenceID:    fmt.Sprintf("bet-batch-%d", idx),
					IdempotencyKey: idemKeys[idx],
					Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
				})
				switch {
				case trErr == nil:
					if len(res.Value.Entries) != 2 || res.Value.Entries[0].ID == 0 || res.Value.Entries[1].ID == 0 {
						t.Errorf("expected 2 entries with populated IDs, got %+v", res.Value.Entries)
					}
					atomic.AddInt64(&okCount, 1)
				case errors.Is(trErr, domain.ErrInsufficientFunds):
					atomic.AddInt64(&insuffCount, 1)
				default:
					atomic.AddInt64(&otherErr, 1)
					t.Errorf("unexpected transfer err idx=%d: %v", idx, trErr)
				}
			}(i)
		}
		wg.Wait()

		if okCount != 9 || insuffCount != 3 || otherErr != 0 {
			t.Fatalf("unexpected counts ok=%d insuff=%d other=%d", okCount, insuffCount, otherErr)
		}

		// Replay idempotente pelo lote para um sucesso + conflito para mesmo key com valor diferente.
		replayRes, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   wallets[1].ID,
			ToWalletID:     house.ID,
			Amount:         100,
			ReferenceID:    "bet-batch-1",
			IdempotencyKey: idemKeys[1],
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil || !replayRes.Replayed {
			t.Fatalf("expected idempotent replay, got replayed=%v err=%v", replayRes.Replayed, err)
		}
		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   wallets[1].ID,
			ToWalletID:     house.ID,
			Amount:         101,
			ReferenceID:    "bet-batch-1",
			IdempotencyKey: idemKeys[1],
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); !errors.Is(err, domain.ErrIdempotencyConflict) {
			t.Fatalf("expected ErrIdempotencyConflict, got %v", err)
		}

		rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "batch-test"})
		if err != nil {
			t.Fatal(err)
		}
		if rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
			t.Fatalf("reconciliation failed: %+v", rep)
		}
	})

	t.Run("pre_commit_hook_rollback_leaves_zero_partial_state", func(t *testing.T) {
		_, svc := setupService(t, 16)
		ctx := context.Background()

		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      4,
			MaxWindow:         5 * time.Millisecond,
			MaxQueuePerWallet: 32,
			MaxLanes:          8,
		})
		t.Cleanup(func() { _ = svc.Close(context.Background()) })

		p1 := createAndFundPlayer(t, svc, "bt-rb-1", 500)
		house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
		if err != nil {
			t.Fatal(err)
		}

		injectedErr := errors.New("injected pre-commit rollback")
		svc.SetPreCommitHook(func(ctx context.Context, op string) error {
			if op == "transfer_batch" {
				return injectedErr
			}
			return nil
		})
		_, trErr := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     house.ID,
			Amount:         200,
			ReferenceID:    "rb-ref",
			IdempotencyKey: "rb-idem-1",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if !errors.Is(trErr, injectedErr) {
			t.Fatalf("expected injected rollback err, got %v", trErr)
		}
		svc.SetPreCommitHook(nil)

		// Saldo permanece 500 e a mesma chave pode ser reenviada após rollback.
		wAfter, err := svc.GetWallet(ctx, p1.ID)
		if err != nil || wAfter.AvailableBalance != 500 {
			t.Fatalf("expected balance intact=500 after rollback, got %d err=%v", wAfter.AvailableBalance, err)
		}
		res, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID:   p1.ID,
			ToWalletID:     house.ID,
			Amount:         200,
			ReferenceID:    "rb-ref",
			IdempotencyKey: "rb-idem-1",
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil || res.Replayed {
			t.Fatalf("expected fresh commit after previous rollback, got replayed=%v err=%v", res.Replayed, err)
		}

		rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "batch-test"})
		if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
			t.Fatalf("reconciliation failed: %+v err=%v", rep, err)
		}
	})
}
