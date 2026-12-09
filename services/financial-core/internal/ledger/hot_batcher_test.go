package ledger

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
)

func TestHotLaneBatcher(t *testing.T) {
	t.Run("batches_by_max_size_and_window", func(t *testing.T) {
		var mu sync.Mutex
		var batchSizes []int
		hotWallet := uuid.New()

		b := NewHotLaneBatcher(HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      4,
			MaxWindow:         15 * time.Millisecond,
			MaxQueuePerWallet: 64,
			MaxLanes:          16,
			IdleTimeout:       50 * time.Millisecond,
		}, func(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome {
			time.Sleep(5 * time.Millisecond)
			mu.Lock()
			batchSizes = append(batchSizes, len(reqs))
			mu.Unlock()
			out := make([]BatchTransferOutcome, len(reqs))
			for i, r := range reqs {
				out[i] = BatchTransferOutcome{
					Result: IdempotentResult[TransactionDTO]{
						Value: TransactionDTO{ReferenceID: r.ReferenceID},
					},
				}
			}
			return out
		}, nil, HotBatchHooks{})
		t.Cleanup(func() { _ = b.Close(context.Background()) })

		var wg sync.WaitGroup
		const total = 10
		wg.Add(total)
		for i := 0; i < total; i++ {
			go func(idx int) {
				defer wg.Done()
				res, err := b.Submit(context.Background(), TransferRequest{
					FromWalletID:   uuid.New(),
					ToWalletID:     hotWallet,
					Amount:         10,
					ReferenceID:    "ref",
					IdempotencyKey: uuid.NewString(),
					Actor:          Actor{Type: "service", ID: "test-suite"},
				})
				if err != nil || res.Value.ReferenceID != "ref" {
					t.Errorf("Submit %d err=%v ref=%q", idx, err, res.Value.ReferenceID)
				}
			}(i)
		}
		wg.Wait()

		mu.Lock()
		defer mu.Unlock()
		sum := 0
		for _, sz := range batchSizes {
			if sz > 4 {
				t.Fatalf("batch size exceeded MaxBatchSize=4: got %d", sz)
			}
			sum += sz
		}
		if sum != total {
			t.Fatalf("expected %d total processed items, got %d", total, sum)
		}
		if len(batchSizes) >= total {
			t.Fatalf("expected microbatching (<%d batches), got %v", total, batchSizes)
		}
	})

	t.Run("backpressure_when_queue_full", func(t *testing.T) {
		gate := make(chan struct{})
		entered := make(chan struct{})
		var once sync.Once
		hotWallet := uuid.New()

		b := NewHotLaneBatcher(HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      1,
			MaxWindow:         time.Millisecond,
			MaxQueuePerWallet: 2,
			MaxLanes:          8,
			IdleTimeout:       100 * time.Millisecond,
		}, func(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome {
			once.Do(func() { close(entered) })
			<-gate
			return make([]BatchTransferOutcome, len(reqs))
		}, nil, HotBatchHooks{})
		var gateOnce sync.Once
		releaseGate := func() { gateOnce.Do(func() { close(gate) }) }
		defer func() {
			releaseGate()
			_ = b.Close(context.Background())
		}()

		var wg sync.WaitGroup
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotWallet, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
		}()
		<-entered

		// Preenche os 2 slots da fila enquanto lane está bloqueada.
		for i := 0; i < 2; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				_, _ = b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotWallet, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
			}()
		}
		time.Sleep(25 * time.Millisecond)

		_, err := b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotWallet, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
		if !errors.Is(err, domain.ErrBackpressure) {
			t.Fatalf("expected ErrBackpressure, got %v", err)
		}
		releaseGate()
		wg.Wait()
	})

	t.Run("pre_dequeue_cancellation_skips_execution", func(t *testing.T) {
		gate := make(chan struct{})
		entered := make(chan struct{})
		var once sync.Once
		var executed atomic.Int64
		hotWallet := uuid.New()

		b := NewHotLaneBatcher(HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      1,
			MaxWindow:         time.Millisecond,
			MaxQueuePerWallet: 8,
			MaxLanes:          8,
			IdleTimeout:       50 * time.Millisecond,
		}, func(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome {
			executed.Add(int64(len(reqs)))
			once.Do(func() { close(entered) })
			<-gate
			return make([]BatchTransferOutcome, len(reqs))
		}, nil, HotBatchHooks{})
		defer func() { _ = b.Close(context.Background()) }()

		var wg sync.WaitGroup
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotWallet, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
		}()
		<-entered

		cctx, cancel := context.WithTimeout(context.Background(), 15*time.Millisecond)
		defer cancel()
		_, err := b.Submit(cctx, TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotWallet, Amount: 1, IdempotencyKey: "cancelled", Actor: Actor{Type: "service", ID: "test-suite"}})
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("expected DeadlineExceeded, got %v", err)
		}
		close(gate)
		wg.Wait()

		if executed.Load() != 1 {
			t.Fatalf("cancelled pre-dequeue request must not execute: executed=%d", executed.Load())
		}
	})

	t.Run("independent_lanes_and_graceful_close_drain", func(t *testing.T) {
		hotA := uuid.New()
		hotB := uuid.New()
		gateA := make(chan struct{})
		enteredA := make(chan struct{})
		var doneCount atomic.Int64

		b := NewHotLaneBatcher(HotBatchConfig{
			Enabled:           true,
			MaxBatchSize:      4,
			MaxWindow:         2 * time.Millisecond,
			MaxQueuePerWallet: 16,
			MaxLanes:          8,
			IdleTimeout:       40 * time.Millisecond,
		}, func(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome {
			if reqs[0].ToWalletID == hotA {
				select {
				case <-enteredA:
				default:
					close(enteredA)
				}
				<-gateA
			}
			doneCount.Add(int64(len(reqs)))
			return make([]BatchTransferOutcome, len(reqs))
		}, nil, HotBatchHooks{})

		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			_, _ = b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotA, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
		}()
		<-enteredA
		go func() {
			defer wg.Done()
			// Lane B deve concluir mesmo com lane A bloqueada (isolamento/fairness).
			_, err := b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotB, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}})
			if err != nil {
				t.Errorf("lane B submit failed: %v", err)
			}
		}()
		time.Sleep(25 * time.Millisecond)
		if doneCount.Load() < 1 {
			t.Fatalf("expected independent lane B to finish while lane A blocked")
		}
		close(gateA)
		wg.Wait()

		closeCtx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		if err := b.Close(closeCtx); err != nil {
			t.Fatalf("Close failed: %v", err)
		}
		if _, err := b.Submit(context.Background(), TransferRequest{FromWalletID: uuid.New(), ToWalletID: hotB, Amount: 1, Actor: Actor{Type: "service", ID: "test-suite"}}); !errors.Is(err, domain.ErrBackpressure) {
			t.Fatalf("expected ErrBackpressure after Close, got %v", err)
		}
	})
}
