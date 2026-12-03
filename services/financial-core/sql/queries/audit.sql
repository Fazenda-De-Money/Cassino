-- name: InsertAuditEvent :one
INSERT INTO audit_events (
    event_uid, actor_type, actor_id, action, entity_type, entity_id,
    idempotency_key, trace_id, before_state, after_state, metadata
) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10, $11
)
RETURNING id, event_uid, actor_type, actor_id, action, entity_type, entity_id, idempotency_key, trace_id, before_state, after_state, metadata, created_at;

-- name: InsertAuditEventExec :exec
INSERT INTO audit_events (
    event_uid, actor_type, actor_id, action, entity_type, entity_id,
    idempotency_key, trace_id, before_state, after_state, metadata
) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10, $11
);

-- name: ListAuditEventsByEntity :many
SELECT id, event_uid, actor_type, actor_id, action, entity_type, entity_id, idempotency_key, trace_id, before_state, after_state, metadata, created_at
FROM audit_events
WHERE entity_id = $1
ORDER BY id DESC
LIMIT $2;

-- name: ListRecentAuditEvents :many
SELECT id, event_uid, actor_type, actor_id, action, entity_type, entity_id, idempotency_key, trace_id, before_state, after_state, metadata, created_at
FROM audit_events
ORDER BY id DESC
LIMIT $1;
