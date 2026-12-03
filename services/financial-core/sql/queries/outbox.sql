-- name: InsertOutboxEvent :one
INSERT INTO outbox_events (
    event_uid, aggregate_type, aggregate_id, event_type, payload, headers
) VALUES (
    $1, $2, $3, $4, $5, $6
)
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at;

-- name: InsertOutboxEventExec :exec
INSERT INTO outbox_events (
    event_uid, aggregate_type, aggregate_id, event_type, payload, headers
) VALUES (
    $1, $2, $3, $4, $5, $6
);

-- name: ClaimOutboxBatch :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at
FROM outbox_events
WHERE status IN ('PENDING', 'FAILED') AND next_attempt_at <= now()
ORDER BY id ASC
LIMIT $1
FOR UPDATE SKIP LOCKED;

-- name: MarkOutboxPublished :one
UPDATE outbox_events
SET
    status = 'PUBLISHED',
    published_at = now(),
    last_error = ''
WHERE id = $1
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at;

-- name: MarkOutboxFailed :one
UPDATE outbox_events
SET
    status = 'FAILED',
    attempts = attempts + 1,
    next_attempt_at = $2,
    last_error = $3
WHERE id = $1
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at;

-- name: ListOutboxEventsAfterID :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at
FROM outbox_events
WHERE id > $1
ORDER BY id ASC
LIMIT $2;

-- name: ListRecentOutboxEvents :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at
FROM outbox_events
ORDER BY id DESC
LIMIT $1;
