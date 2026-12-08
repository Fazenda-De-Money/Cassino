-- name: InsertOutboxEvent :one
INSERT INTO outbox_events (
    event_uid, aggregate_type, aggregate_id, event_type, payload, headers
) VALUES (
    $1, $2, $3, $4, $5, $6
)
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at;

-- name: InsertOutboxEventExec :exec
INSERT INTO outbox_events (
    event_uid, aggregate_type, aggregate_id, event_type, payload, headers
) VALUES (
    $1, $2, $3, $4, $5, $6
);

-- name: ClaimOutboxBatch :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at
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
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at;

-- name: MarkOutboxFailed :one
UPDATE outbox_events
SET
    status = 'FAILED',
    attempts = attempts + 1,
    next_attempt_at = $2,
    last_error = $3
WHERE id = $1
RETURNING id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at;

-- name: ListOutboxEventsAfterID :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at
FROM outbox_events
WHERE id > $1
ORDER BY id ASC
LIMIT $2;

-- name: ListRecentOutboxEvents :many
SELECT id, event_uid, aggregate_type, aggregate_id, event_type, payload, headers, status, attempts, next_attempt_at, published_at, last_error, created_at, claim_id, claimed_at, lease_expires_at
FROM outbox_events
ORDER BY id DESC
LIMIT $1;

-- name: ClaimOutboxBatchWithLease :many
WITH candidate AS (
    SELECT id
    FROM outbox_events
    WHERE (status IN ('PENDING', 'FAILED') AND next_attempt_at <= now())
       OR (status = 'CLAIMED' AND lease_expires_at <= now())
    ORDER BY id ASC
    LIMIT $1
    FOR UPDATE SKIP LOCKED
)
UPDATE outbox_events o
SET
    status = 'CLAIMED',
    claim_id = $2,
    claimed_at = now(),
    lease_expires_at = $3
FROM candidate c
WHERE o.id = c.id
RETURNING o.id, o.event_uid, o.aggregate_type, o.aggregate_id, o.event_type, o.payload, o.headers, o.status, o.attempts, o.next_attempt_at, o.published_at, o.last_error, o.created_at, o.claim_id, o.claimed_at, o.lease_expires_at;

-- name: MarkOutboxPublishedWithFencing :execrows
UPDATE outbox_events
SET
    status = 'PUBLISHED',
    published_at = now(),
    last_error = '',
    claim_id = NULL,
    claimed_at = NULL,
    lease_expires_at = NULL
WHERE id = $1 AND claim_id = $2 AND status = 'CLAIMED';

-- name: MarkOutboxFailedWithFencing :execrows
UPDATE outbox_events
SET
    status = CASE WHEN attempts + 1 >= $5 THEN 'DEAD_LETTER' ELSE 'FAILED' END,
    attempts = attempts + 1,
    next_attempt_at = $3,
    last_error = $4,
    claim_id = NULL,
    claimed_at = NULL,
    lease_expires_at = NULL
WHERE id = $1 AND claim_id = $2 AND status = 'CLAIMED';

-- name: CountOutboxBacklogByStatus :many
SELECT status, COUNT(*)::bigint AS total
FROM outbox_events
GROUP BY status;
