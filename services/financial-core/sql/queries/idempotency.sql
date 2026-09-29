-- name: TryInsertIdempotencyKey :one
INSERT INTO idempotency_keys (
    operation, key, request_hash, status
) VALUES (
    $1, $2, $3, 'IN_PROGRESS'
)
ON CONFLICT (operation, key) DO NOTHING
RETURNING operation, key, request_hash, status, response_status, response_body, resource_id, created_at, updated_at, expires_at;

-- name: GetIdempotencyKeyForUpdate :one
SELECT operation, key, request_hash, status, response_status, response_body, resource_id, created_at, updated_at, expires_at
FROM idempotency_keys
WHERE operation = $1 AND key = $2
FOR UPDATE;

-- name: CompleteIdempotencyKey :one
UPDATE idempotency_keys
SET
    status = 'COMPLETED',
    response_status = $3,
    response_body = $4,
    resource_id = $5,
    updated_at = now()
WHERE operation = $1 AND key = $2
RETURNING operation, key, request_hash, status, response_status, response_body, resource_id, created_at, updated_at, expires_at;

-- name: CompleteIdempotencyKeyExec :exec
UPDATE idempotency_keys
SET
    status = 'COMPLETED',
    response_status = $3,
    response_body = $4,
    resource_id = $5,
    updated_at = now()
WHERE operation = $1 AND key = $2;

-- name: PruneExpiredIdempotencyKeys :execrows
WITH target AS (
    SELECT operation, key
    FROM idempotency_keys
    WHERE expires_at < now()
    ORDER BY expires_at ASC
    LIMIT $1
)
DELETE FROM idempotency_keys ik
USING target t
WHERE ik.operation = t.operation AND ik.key = t.key;
