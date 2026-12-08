package ledger

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestWalletLockCoordinator_OrderingAndCleanup(t *testing.T) {
	coord := newWalletLockCoordinator()
	a := uuid.MustParse("00000000-0000-0000-0000-000000000001")
	b := uuid.MustParse("00000000-0000-0000-0000-000000000002")

	// Duplicatas e ordem invertida nao devem causar deadlock nem double-lock
	var wg sync.WaitGroup
	for i := 0; i < 64; i++ {
		wg.Add(1)
		go func(iter int) {
			defer wg.Done()
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()

			var rel func()
			var err error
			if iter%2 == 0 {
				rel, err = coord.Acquire(ctx, a, b, a)
			} else {
				rel, err = coord.Acquire(ctx, b, a, b)
			}
			if err != nil {
				t.Errorf("unexpected Acquire error: %v", err)
				return
			}
			rel()
		}(i)
	}
	wg.Wait()

	if coord.Len() != 0 {
		t.Fatalf("expected empty lock coordinator after releases, got Len=%d", coord.Len())
	}
}

func TestWalletLockCoordinator_ContextBackpressure(t *testing.T) {
	coord := newWalletLockCoordinator()
	hot := uuid.New()

	rel, err := coord.Acquire(context.Background(), hot)
	if err != nil {
		t.Fatalf("initial Acquire failed: %v", err)
	}

	waitCtx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()

	if _, err := coord.Acquire(waitCtx, hot); err == nil {
		t.Fatal("expected context deadline exceeded while hot wallet lock held")
	}

	rel()
	if coord.Len() != 0 {
		t.Fatalf("expected Len=0 after release following timeout, got %d", coord.Len())
	}
}
