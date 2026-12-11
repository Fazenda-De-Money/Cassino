package ledger_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/anishathalye/porcupine"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"go.uber.org/goleak"
)

type linOpInput struct {
	isRead bool
	amount int64
}

type linOpOutput struct {
	isRead  bool
	ok      bool
	balance int64
}

func makeWalletLinearizabilityModel(initialBalance int64) porcupine.Model {
	return porcupine.Model{
		Init: func() interface{} {
			return initialBalance
		},
		Step: func(state interface{}, input interface{}, output interface{}) (bool, interface{}) {
			bal := state.(int64)
			in := input.(linOpInput)
			out := output.(linOpOutput)
			if in.isRead != out.isRead {
				return false, state
			}
			if in.isRead {
				return out.ok && out.balance == bal, state
			}
			if bal >= in.amount {
				if !out.ok {
					return false, state
				}
				return true, bal - in.amount
			}
			return !out.ok, state
		},
		Equal: func(s1, s2 interface{}) bool {
			return s1.(int64) == s2.(int64)
		},
	}
}

func runLinearizabilityScenario(t *testing.T, enableBatcher bool) {
	t.Helper()
	_, svc := setupService(t, 32)
	ctx := context.Background()

	if enableBatcher {
		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      4,
			MaxWindow:         2 * time.Millisecond,
			MaxQueuePerWallet: 128,
			MaxLanes:          16,
			IdleTimeout:       50 * time.Millisecond,
		})
		t.Cleanup(func() { _ = svc.Close(context.Background()) })
	}

	const initialBalance int64 = 100
	player := createAndFundPlayer(t, svc, fmt.Sprintf("lin-p-%v", enableBatcher), initialBalance)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	const workers = 6
	const roundsPerWorker = 2
	var mu sync.Mutex
	history := make([]porcupine.Operation, 0, workers*roundsPerWorker*2)

	var wg sync.WaitGroup
	start := time.Now()
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func(clientID int) {
			defer wg.Done()
			for r := 0; r < roundsPerWorker; r++ {
				in := linOpInput{amount: 30}
				callTS := time.Since(start).Nanoseconds()
				_, trErr := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   player.ID,
					ToWalletID:     house.ID,
					Amount:         30,
					ReferenceID:    fmt.Sprintf("lin-%d-%d", clientID, r),
					IdempotencyKey: fmt.Sprintf("lin-k-%v-%d-%d", enableBatcher, clientID, r),
					Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
				})
				retTS := time.Since(start).Nanoseconds()
				out := linOpOutput{ok: trErr == nil}
				if trErr != nil && !errors.Is(trErr, domain.ErrInsufficientFunds) {
					t.Errorf("unexpected transfer err: %v", trErr)
				}

				mu.Lock()
				history = append(history, porcupine.Operation{
					ClientId: clientID, Input: in, Call: callTS, Output: out, Return: retTS,
				})
				mu.Unlock()

				rCall := time.Since(start).Nanoseconds()
				wDTO, gErr := svc.GetWallet(ctx, player.ID)
				rRet := time.Since(start).Nanoseconds()
				mu.Lock()
				history = append(history, porcupine.Operation{
					ClientId: clientID,
					Input:    linOpInput{isRead: true},
					Call:     rCall,
					Output:   linOpOutput{isRead: true, ok: gErr == nil, balance: wDTO.AvailableBalance},
					Return:   rRet,
				})
				mu.Unlock()
			}
		}(w)
	}
	wg.Wait()

	model := makeWalletLinearizabilityModel(initialBalance)
	if !porcupine.CheckOperations(model, history) {
		t.Fatalf("linearizability violated (enableBatcher=%v)", enableBatcher)
	}

	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "lin-check"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("reconciliation failed (enableBatcher=%v): %+v err=%v", enableBatcher, rep, err)
	}
}

func TestLinearizability_DefaultAndHotBatcher(t *testing.T) {
	t.Run("default_mode", func(t *testing.T) {
		runLinearizabilityScenario(t, false)
	})
	t.Run("hot_lane_batcher_mode", func(t *testing.T) {
		runLinearizabilityScenario(t, true)
	})
}

func TestBatchConsistency_EdgeCases(t *testing.T) {
	t.Run("double_spend_conservation_and_idempotency_conflict", func(t *testing.T) {
		_, svc := setupService(t, 32)
		ctx := context.Background()
		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled: true, MaxBatchSize: 8, MaxWindow: 3 * time.Millisecond, MaxQueuePerWallet: 256, MaxLanes: 16,
		})
		t.Cleanup(func() { _ = svc.Close(context.Background()) })

		p1 := createAndFundPlayer(t, svc, "cons-p1", 1000)
		house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
		if err != nil {
			t.Fatal(err)
		}

		// 20 débitos concorrentes de 100 numa carteira com 1000 -> exatamente 10 sucessos.
		var okCount, insuffCount atomic.Int64
		var wg sync.WaitGroup
		for i := 0; i < 20; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				_, trErr := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID: p1.ID, ToWalletID: house.ID, Amount: 100,
					ReferenceID: fmt.Sprintf("ds-%d", idx), IdempotencyKey: fmt.Sprintf("ds-k-%d-%s", idx, uuid.NewString()),
					Actor: ledger.Actor{Type: "service", ID: "test-suite"},
				})
				switch {
				case trErr == nil:
					okCount.Add(1)
				case errors.Is(trErr, domain.ErrInsufficientFunds):
					insuffCount.Add(1)
				default:
					t.Errorf("unexpected err: %v", trErr)
				}
			}(i)
		}
		wg.Wait()
		if okCount.Load() != 10 || insuffCount.Load() != 10 {
			t.Fatalf("expected 10 ok / 10 insufficient, got ok=%d insuff=%d", okCount.Load(), insuffCount.Load())
		}

		// Conflito de chave idempotente dentro do mesmo lote.
		p2 := createAndFundPlayer(t, svc, "cons-p2", 500)
		sharedKey := "conflict-batch-" + uuid.NewString()
		var cOK, cConflict atomic.Int64
		for _, amt := range []int64{100, 150} {
			wg.Add(1)
			go func(a int64) {
				defer wg.Done()
				_, trErr := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID: p2.ID, ToWalletID: house.ID, Amount: a,
					ReferenceID: "conflict-ref", IdempotencyKey: sharedKey,
					Actor: ledger.Actor{Type: "service", ID: "test-suite"},
				})
				if trErr == nil {
					cOK.Add(1)
				} else if errors.Is(trErr, domain.ErrIdempotencyConflict) {
					cConflict.Add(1)
				} else {
					t.Errorf("unexpected conflict test err: %v", trErr)
				}
			}(amt)
		}
		wg.Wait()
		if cOK.Load() != 1 || cConflict.Load() != 1 {
			t.Fatalf("expected 1 ok and 1 ErrIdempotencyConflict, got ok=%d conflict=%d", cOK.Load(), cConflict.Load())
		}

		rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "cons-check"})
		if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
			t.Fatalf("reconciliation failed: %+v err=%v", rep, err)
		}
	})

	t.Run("post_commit_caller_cancellation_and_idempotent_replay", func(t *testing.T) {
		_, svc := setupService(t, 16)
		ctx := context.Background()
		svc.SetHotBatchConfig(ledger.HotBatchConfig{
			Enabled: true, MaxBatchSize: 2, MaxWindow: 2 * time.Millisecond, MaxQueuePerWallet: 32, MaxLanes: 8,
		})
		t.Cleanup(func() { _ = svc.Close(context.Background()) })

		p1 := createAndFundPlayer(t, svc, "cancel-p1", 500)
		house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
		if err != nil {
			t.Fatal(err)
		}

		// Delay determinístico dentro do hook pré-commit para que o caller expire após o dequeue.
		svc.SetPreCommitHook(func(ctx context.Context, op string) error {
			if op == "transfer_batch" {
				time.Sleep(60 * time.Millisecond)
			}
			return nil
		})

		idemKey := "post-commit-cancel-" + uuid.NewString()
		shortCtx, cancel := context.WithTimeout(ctx, 20*time.Millisecond)
		defer cancel()

		_, trErr := svc.Transfer(shortCtx, ledger.TransferRequest{
			FromWalletID: p1.ID, ToWalletID: house.ID, Amount: 120,
			ReferenceID: "pc-ref", IdempotencyKey: idemKey,
			Actor: ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if !errors.Is(trErr, context.DeadlineExceeded) {
			t.Fatalf("expected DeadlineExceeded on caller side, got %v", trErr)
		}
		svc.SetPreCommitHook(nil)

		// Aguarda conclusão do commit em andamento e valida recuperação via replay idempotente.
		time.Sleep(80 * time.Millisecond)
		replay, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID: p1.ID, ToWalletID: house.ID, Amount: 120,
			ReferenceID: "pc-ref", IdempotencyKey: idemKey,
			Actor: ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil || !replay.Replayed {
			t.Fatalf("expected idempotent replay after post-commit caller timeout, got replayed=%v err=%v", replay.Replayed, err)
		}
		w, err := svc.GetWallet(ctx, p1.ID)
		if err != nil || w.AvailableBalance != 380 {
			t.Fatalf("expected balance=380 (debited once), got %d err=%v", w.AvailableBalance, err)
		}
	})
}

func TestGoleak_HotBatcherAndRelay(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartEnv failed: %v", err)
	}
	tel, err := telemetry.New("core-zero-goleak", env.Pool)
	if err != nil {
		env.Close()
		t.Fatalf("telemetry.New failed: %v", err)
	}
	var cc *cache.Client
	if env.RedisAddr != "" {
		cc = cache.New(env.RedisAddr, time.Minute)
	}

	svc := ledger.NewService(env.Pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	svc.SetHotBatchConfig(ledger.HotBatchConfig{
		Enabled: true, MaxBatchSize: 8, MaxWindow: 2 * time.Millisecond, MaxQueuePerWallet: 64, MaxLanes: 16, IdleTimeout: 40 * time.Millisecond,
	})

	p1 := createAndFundPlayer(t, svc, "goleak-p1", 500)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 4; i++ {
		if _, err := svc.Transfer(ctx, ledger.TransferRequest{
			FromWalletID: p1.ID, ToWalletID: house.ID, Amount: 10,
			ReferenceID: fmt.Sprintf("gl-%d", i), IdempotencyKey: "gl-k-" + uuid.NewString(),
			Actor: ledger.Actor{Type: "service", ID: "test-suite"},
		}); err != nil {
			t.Fatal(err)
		}
	}
	relay := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(context.Context, ledger.OutboxEventDTO) error { return nil }), 20)
	if _, _, err := relay.DispatchOnce(ctx); err != nil {
		t.Fatal(err)
	}

	closeCtx, closeCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer closeCancel()
	if err := svc.Close(closeCtx); err != nil {
		t.Fatalf("svc.Close: %v", err)
	}
	if cc != nil {
		_ = cc.Close()
	}
	_ = tel.Shutdown(closeCtx)
	env.Close()

	goleak.VerifyNone(t,
		goleak.IgnoreTopFunction("github.com/jackc/pgx/v5/pgxpool.(*Pool).backgroundHealthCheck"),
		goleak.IgnoreTopFunction("database/sql.(*DB).connectionOpener"),
	)
}
