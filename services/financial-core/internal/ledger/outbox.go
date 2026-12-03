package ledger

import (
	"context"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/jackc/pgx/v5"
)

const (
	maxOutboxBatchSize   = 500
	outboxPublishTimeout = 5 * time.Second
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
	svc         *Service
	publisher   EventPublisher
	batchSize   int32
	baseBackoff time.Duration
	maxBackoff  time.Duration
}

func NewOutboxRelay(svc *Service, publisher EventPublisher, batchSize int32) *OutboxRelay {
	if batchSize <= 0 {
		batchSize = 100
	}
	if batchSize > maxOutboxBatchSize {
		batchSize = maxOutboxBatchSize
	}
	return &OutboxRelay{
		svc:         svc,
		publisher:   publisher,
		batchSize:   batchSize,
		baseBackoff: 100 * time.Millisecond,
		maxBackoff:  30 * time.Second,
	}
}

// DispatchOnce processa até batchSize eventos pendentes usando FOR UPDATE SKIP LOCKED.
func (r *OutboxRelay) DispatchOnce(ctx context.Context) (published int, failed int, err error) {
	err = r.svc.withTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		batch, qErr := q.ClaimOutboxBatch(ctx, r.batchSize)
		if qErr != nil {
			return qErr
		}
		for _, row := range batch {
			dto := outboxToDTO(row)
			pubCtx, cancel := context.WithTimeout(ctx, outboxPublishTimeout)
			pErr := r.publisher.Publish(pubCtx, dto)
			cancel()
			if pErr != nil {
				nextAt := time.Now().UTC().Add(r.backoffWithJitter(int(row.Attempts)))
				if _, mErr := q.MarkOutboxFailed(ctx, db.MarkOutboxFailedParams{
					ID:            row.ID,
					NextAttemptAt: nextAt,
					LastError:     pErr.Error(),
				}); mErr != nil {
					return mErr
				}
				failed++
				continue
			}
			if _, mErr := q.MarkOutboxPublished(ctx, row.ID); mErr != nil {
				return mErr
			}
			published++
		}
		return nil
	})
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

// ReplayEvents reprocessa eventos imutáveis em ordem monotônica estrita (id ASC).
func (s *Service) ReplayEvents(ctx context.Context, afterID int64, limit int32, handler func(ctx context.Context, evt OutboxEventDTO) error) (lastID int64, processed int, err error) {
	if limit <= 0 || limit > 1000 {
		limit = 200
	}
	lastID = afterID
	for {
		rows, qErr := s.queries.ListOutboxEventsAfterID(ctx, db.ListOutboxEventsAfterIDParams{
			ID:    lastID,
			Limit: limit,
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
