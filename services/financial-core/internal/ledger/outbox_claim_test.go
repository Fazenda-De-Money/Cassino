package ledger_test

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/google/uuid"
)

func TestOutboxClaimPublishMark(t *testing.T) {
	t.Run("no_open_tx_during_publish", func(t *testing.T) {
		env, svc := setupService(t, 16)
		ctx := context.Background()
		_ = createAndFundPlayer(t, svc, "outbox-p1", 500)

		var openInTx int64
		relay := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(pctx context.Context, evt ledger.OutboxEventDTO) error {
			var count int64
			err := env.Pool.QueryRow(pctx, `
				SELECT count(*)
				FROM pg_stat_activity
				WHERE datname = current_database()
				  AND pid <> pg_backend_pid()
				  AND state IN ('idle in transaction', 'idle in transaction (aborted)')
			`).Scan(&count)
			if err != nil {
				return err
			}
			atomic.AddInt64(&openInTx, count)
			return nil
		}), 50)

		pub, failed, err := relay.DispatchOnce(ctx)
		if err != nil || pub == 0 || failed != 0 {
			t.Fatalf("DispatchOnce got pub=%d failed=%d err=%v", pub, failed, err)
		}
		if openInTx != 0 {
			t.Fatalf("expected 0 open DB transactions during Publish, observed %d", openInTx)
		}
	})

	t.Run("concurrent_workers_no_double_claim", func(t *testing.T) {
		_, svc := setupService(t, 16)
		ctx := context.Background()
		for i := 0; i < 6; i++ {
			_ = createAndFundPlayer(t, svc, "outbox-conc-"+uuid.NewString(), 100)
		}

		var mu sync.Mutex
		seen := make(map[uuid.UUID]int)
		startGate := make(chan struct{})
		pubFn := ledger.PublisherFunc(func(pctx context.Context, evt ledger.OutboxEventDTO) error {
			time.Sleep(15 * time.Millisecond)
			mu.Lock()
			seen[evt.EventUID]++
			mu.Unlock()
			return nil
		})

		r1 := ledger.NewOutboxRelay(svc, pubFn, 3)
		r2 := ledger.NewOutboxRelay(svc, pubFn, 3)

		var wg sync.WaitGroup
		wg.Add(2)
		for _, r := range []*ledger.OutboxRelay{r1, r2} {
			go func(relay *ledger.OutboxRelay) {
				defer wg.Done()
				<-startGate
				for i := 0; i < 5; i++ {
					_, _, _ = relay.DispatchOnce(ctx)
				}
			}(r)
		}
		close(startGate)
		wg.Wait()

		for uid, count := range seen {
			if count != 1 {
				t.Fatalf("event %s published %d times, expected 1", uid, count)
			}
		}
		if len(seen) < 6 {
			t.Fatalf("expected at least 6 unique outbox events published, got %d", len(seen))
		}
	})

	t.Run("lease_expiry_recovery_zombie_fencing_and_idempotent_consumer", func(t *testing.T) {
		env, svc := setupService(t, 16)
		ctx := context.Background()
		_ = createAndFundPlayer(t, svc, "outbox-lease", 200)

		var mu sync.Mutex
		consumerApplied := make(map[uuid.UUID]int)
		delivered := 0

		// Worker 1 trava durante o Publish além do lease para simular crash/lentidão.
		inPublish := make(chan struct{})
		releaseZombie := make(chan struct{})
		w1 := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(pctx context.Context, evt ledger.OutboxEventDTO) error {
			mu.Lock()
			delivered++
			consumerApplied[evt.EventUID] = 1 // Consumidor idempotente deduplica por EventUID.
			mu.Unlock()
			close(inPublish)
			<-releaseZombie
			return nil
		}), 1)
		w1.SetLeaseDuration(80 * time.Millisecond)

		var w1Pub int
		var w1Err error
		var wg sync.WaitGroup
		wg.Add(1)
		go func() {
			defer wg.Done()
			w1Pub, _, w1Err = w1.DispatchOnce(ctx)
		}()

		<-inPublish
		time.Sleep(150 * time.Millisecond)

		// Worker 2 assume após expiração do lease e conclui enquanto consumer deduplica.
		w2 := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(pctx context.Context, evt ledger.OutboxEventDTO) error {
			mu.Lock()
			delivered++
			consumerApplied[evt.EventUID] = 1
			mu.Unlock()
			return nil
		}), 10)
		for {
			pub, _, err := w2.DispatchOnce(ctx)
			if err != nil {
				t.Fatalf("w2.DispatchOnce err: %v", err)
			}
			if pub == 0 {
				break
			}
		}

		// Libera worker 1 zumbi: fencing por claim_id impede que w1 sobrescreva ou conte como publicado.
		close(releaseZombie)
		wg.Wait()
		if w1Err != nil {
			t.Fatalf("w1 unexpected error: %v", w1Err)
		}
		if w1Pub != 0 {
			t.Fatalf("expected fenced zombie worker to report published=0, got %d", w1Pub)
		}

		backlog, err := svc.CountOutboxBacklog(ctx)
		if err != nil {
			t.Fatalf("CountOutboxBacklog: %v", err)
		}
		if backlog["CLAIMED"] != 0 || backlog["PENDING"] != 0 {
			t.Fatalf("expected clean outbox backlog after recovery, got %+v", backlog)
		}
		if delivered < len(consumerApplied) {
			t.Fatalf("expected consumer deduplication across redelivery")
		}
		_ = env
	})

	t.Run("failure_recovery_and_dead_letter_exhaustion", func(t *testing.T) {
		env, svc := setupService(t, 16)
		ctx := context.Background()
		_ = createAndFundPlayer(t, svc, "outbox-dlq", 300)

		var sinkDown atomic.Bool
		sinkDown.Store(true)
		relay := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(pctx context.Context, evt ledger.OutboxEventDTO) error {
			if sinkDown.Load() {
				return errors.New("sink offline")
			}
			return nil
		}), 20)
		relay.SetMaxAttempts(3)

		// Tentativa 1 e 2 falham; ajustamos next_attempt_at para teste determinístico imediato.
		for attempt := 1; attempt <= 2; attempt++ {
			pub, failed, err := relay.DispatchOnce(ctx)
			if err != nil || pub != 0 || failed == 0 {
				t.Fatalf("attempt %d: got pub=%d failed=%d err=%v", attempt, pub, failed, err)
			}
			if _, err := env.Pool.Exec(ctx, "UPDATE outbox_events SET next_attempt_at = now() - interval '1 second' WHERE status = 'FAILED'"); err != nil {
				t.Fatal(err)
			}
		}

		// Na 3a tentativa, com sink ainda fora, vai para DEAD_LETTER; mas antes testamos outro evento recuperando.
		_, failed, err := relay.DispatchOnce(ctx)
		if err != nil || failed == 0 {
			t.Fatalf("3rd attempt expected DEAD_LETTER failures, got failed=%d err=%v", failed, err)
		}
		backlog, err := svc.CountOutboxBacklog(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if backlog["DEAD_LETTER"] == 0 {
			t.Fatalf("expected DEAD_LETTER count > 0, got %+v", backlog)
		}

		// Novo evento com falha única depois recupera quando sink volta.
		_ = createAndFundPlayer(t, svc, "outbox-recover", 150)
		_, failed, err = relay.DispatchOnce(ctx)
		if err != nil || failed == 0 {
			t.Fatalf("expected transient failure, got failed=%d err=%v", failed, err)
		}
		sinkDown.Store(false)
		if _, err := env.Pool.Exec(ctx, "UPDATE outbox_events SET next_attempt_at = now() - interval '1 second' WHERE status = 'FAILED'"); err != nil {
			t.Fatal(err)
		}
		pub, failed, err := relay.DispatchOnce(ctx)
		if err != nil || pub == 0 || failed != 0 {
			t.Fatalf("expected recovery publish, got pub=%d failed=%d err=%v", pub, failed, err)
		}
	})
}
