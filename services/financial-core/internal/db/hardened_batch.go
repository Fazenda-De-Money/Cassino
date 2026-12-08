package db

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// InsertOutboxAndAuditBatch envia INSERT de outbox_events e audit_events em um único round-trip pgx.Batch.
func (q *Queries) InsertOutboxAndAuditBatch(ctx context.Context, outbox InsertOutboxEventExecParams, audit InsertAuditEventExecParams) error {
	var batch pgx.Batch
	batch.Queue(insertOutboxEventExec,
		outbox.EventUid, outbox.AggregateType, outbox.AggregateID, outbox.EventType, outbox.Payload, outbox.Headers,
	)
	batch.Queue(insertAuditEventExec,
		audit.EventUid, audit.ActorType, audit.ActorID, audit.Action, audit.EntityType, audit.EntityID,
		audit.IdempotencyKey, audit.TraceID, audit.BeforeState, audit.AfterState, audit.Metadata,
	)
	br := q.db.SendBatch(ctx, &batch)
	defer func() { _ = br.Close() }()
	if _, err := br.Exec(); err != nil {
		return err
	}
	if _, err := br.Exec(); err != nil {
		return err
	}
	return br.Close()
}
