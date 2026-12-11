package ledger

import (
	"cmp"
	"context"
	"slices"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const (
	maxOutboxBatchSize      = 500
	outboxPublishTimeout    = 5 * time.Second
	defaultOutboxLease      = 30 * time.Second
	defaultOutboxMaxAttempt = 10
)

// EventPublisher define o destino de publicação dos eventos do Transactional Outbox.
type EventPublisher interface {
	Publish(ctx context.Context, evt OutboxEventDTO) error
}

type PublisherFunc func(ctx context.Context, evt OutboxEventDTO) error

func (f PublisherFunc) Publish(ctx context.Context, evt OutboxEventDTO) error {
	return f(ctx, evt)
}

type OutboxRelay struct {
	svc           *Service
	publisher     EventPublisher
	batchSize     int32
	baseBackoff   time.Duration
	maxBackoff    time.Duration
	leaseDuration time.Duration
	maxAttempts   int32
}

func NewOutboxRelay(svc *Service, publisher EventPublisher, batchSize int32) *OutboxRelay {
	if batchSize <= 0 {
		batchSize = 100
	}
	if batchSize > maxOutboxBatchSize {
		batchSize = maxOutboxBatchSize
	}
	return &OutboxRelay{
		svc:           svc,
		publisher:     publisher,
		batchSize:     batchSize,
		baseBackoff:   100 * time.Millisecond,
		maxBackoff:    30 * time.Second,
		leaseDuration: defaultOutboxLease,
		maxAttempts:   defaultOutboxMaxAttempt,
	}
}

func (r *OutboxRelay) SetLeaseDuration(d time.Duration) {
	if d > 0 {
		r.leaseDuration = d
	}
}

func (r *OutboxRelay) SetMaxAttempts(n int32) {
	if n > 0 {
		r.maxAttempts = n
	}
}

// DispatchOnce executa Claim -> Publish (sem transação aberta) -> Mark com fencing token.
func (r *OutboxRelay) DispatchOnce(ctx context.Context) (published int, failed int, err error) {
	claimID := uuid.New()
	leaseExpiresAt := time.Now().UTC().Add(r.leaseDuration)

	var claimed []db.OutboxEvent
	relayCtx := WithDBActor(ctx, Actor{Type: "service", ID: "outbox-relay"})
	err = r.svc.withTx(relayCtx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		batch, qErr := q.ClaimOutboxBatchWithLease(ctx, db.ClaimOutboxBatchWithLeaseParams{
			Limit:          r.batchSize,
			ClaimID:        &claimID,
			LeaseExpiresAt: &leaseExpiresAt,
		})
		if qErr != nil {
			return qErr
		}
		claimed = batch
		return nil
	})
	if err != nil || len(claimed) == 0 {
		return 0, 0, err
	}

	slices.SortFunc(claimed, func(a, b db.OutboxEvent) int {
		return cmp.Compare(a.ID, b.ID)
	})

	type outcome struct {
		row    db.OutboxEvent
		pubErr error
	}
	outcomes := make([]outcome, 0, len(claimed))
	for _, row := range claimed {
		dto := outboxToDTO(row)
		pubCtx, cancel := context.WithTimeout(ctx, outboxPublishTimeout)
		pErr := r.publisher.Publish(pubCtx, dto)
		cancel()
		outcomes = append(outcomes, outcome{row: row, pubErr: pErr})
	}

	var retried, deadLettered, fenced int64
	err = r.svc.withTx(relayCtx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		published, failed, retried, deadLettered, fenced = 0, 0, 0, 0, 0
		for _, out := range outcomes {
			if out.pubErr == nil {
				affected, mErr := q.MarkOutboxPublishedWithFencing(ctx, db.MarkOutboxPublishedWithFencingParams{
					ID:      out.row.ID,
					ClaimID: &claimID,
				})
				if mErr != nil {
					return mErr
				}
				if affected > 0 {
					published++
				} else {
					fenced++
				}
				continue
			}

			nextAt := time.Now().UTC().Add(r.backoffWithJitter(int(out.row.Attempts)))
			affected, mErr := q.MarkOutboxFailedWithFencing(ctx, db.MarkOutboxFailedWithFencingParams{
				ID:            out.row.ID,
				ClaimID:       &claimID,
				NextAttemptAt: nextAt,
				LastError:     out.pubErr.Error(),
				Attempts:      r.maxAttempts,
			})
			if mErr != nil {
				return mErr
			}
			if affected > 0 {
				failed++
				if out.row.Attempts+1 >= r.maxAttempts {
					deadLettered++
				} else {
					retried++
				}
			} else {
				fenced++
			}
		}
		return nil
	})
	if err == nil {
		r.svc.tel.ObserveOutboxDispatch(ctx, "published", int64(published))
		r.svc.tel.ObserveOutboxDispatch(ctx, "retry", retried)
		r.svc.tel.ObserveOutboxDispatch(ctx, "dead_letter", deadLettered)
		r.svc.tel.ObserveOutboxDispatch(ctx, "fenced", fenced)
	}
	return published, failed, err
}

func (r *OutboxRelay) backoffWithJitter(attempt int) time.Duration {
	if attempt < 0 {
		attempt = 0
	}
	if attempt > 10 {
		attempt = 10
	}
	capDur := r.baseBackoff << attempt
	if capDur > r.maxBackoff {
		capDur = r.maxBackoff
	}
	return time.Duration(cryptoRandInt64N(int64(capDur) + 1))
}

func (s *Service) CountOutboxBacklog(ctx context.Context) (map[string]int64, error) {
	var rows []db.CountOutboxBacklogByStatusRow
	err := s.withActorReadTx(ctx, Actor{Type: "service", ID: "outbox-relay"}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		rows, qErr = q.CountOutboxBacklogByStatus(ctx)
		return qErr
	})
	if err != nil {
		return nil, err
	}
	counts := make(map[string]int64, len(rows))
	for _, r := range rows {
		counts[r.Status] = r.Total
	}
	s.tel.SetOutboxBacklog(counts)
	return counts, nil
}

// ReplayEvents reprocessa eventos imutáveis em ordem monotônica estrita (id ASC).
func (s *Service) ReplayEvents(ctx context.Context, afterID int64, limit int32, handler func(ctx context.Context, evt OutboxEventDTO) error) (lastID int64, processed int, err error) {
	if limit <= 0 || limit > 1000 {
		limit = 200
	}
	lastID = afterID
	for {
		var rows []db.OutboxEvent
		qErr := s.withActorReadTx(ctx, Actor{Type: "service", ID: "outbox-relay"}, func(ctx context.Context, q *db.Queries) error {
			var err error
			rows, err = q.ListOutboxEventsAfterID(ctx, db.ListOutboxEventsAfterIDParams{
				ID:    lastID,
				Limit: limit,
			})
			return err
		})
		if qErr != nil {
			return lastID, processed, qErr
		}
		if len(rows) == 0 {
			return lastID, processed, nil
		}
		for _, r := range rows {
			dto := outboxToDTO(r)
			if hErr := handler(ctx, dto); hErr != nil {
				return lastID, processed, hErr
			}
			lastID = r.ID
			processed++
		}
	}
}
