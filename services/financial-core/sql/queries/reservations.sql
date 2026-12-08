-- name: InsertWalletReservation :one
INSERT INTO wallet_reservations (
    id, source_wallet_id, destination_wallet_id, amount, captured_amount,
    currency, status, reference_id, idempotency_key, ledger_transaction_id,
    expires_at, resolved_at, metadata
) VALUES (
    $1, $2, $3, $4, 0,
    $5, 'PENDING', $6, $7, NULL,
    $8, NULL, $9
)
RETURNING id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at;

-- name: GetWalletReservationByID :one
SELECT id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at
FROM wallet_reservations
WHERE id = $1;

-- name: LockWalletReservationByID :one
SELECT id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at
FROM wallet_reservations
WHERE id = $1
FOR UPDATE;

-- name: MarkReservationCaptured :one
UPDATE wallet_reservations
SET
    status = 'CAPTURED',
    captured_amount = $2,
    ledger_transaction_id = $3,
    resolved_at = now(),
    updated_at = now()
WHERE id = $1 AND status = 'PENDING'
RETURNING id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at;

-- name: MarkReservationReleased :one
UPDATE wallet_reservations
SET
    status = 'RELEASED',
    resolved_at = now(),
    updated_at = now()
WHERE id = $1 AND status = 'PENDING'
RETURNING id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at;

-- name: LockExpiredPendingReservations :many
SELECT id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at
FROM wallet_reservations
WHERE status = 'PENDING' AND expires_at <= now()
ORDER BY expires_at ASC, id ASC
LIMIT $1
FOR UPDATE SKIP LOCKED;

-- name: MarkReservationExpired :one
UPDATE wallet_reservations
SET
    status = 'EXPIRED',
    resolved_at = now(),
    updated_at = now()
WHERE id = $1 AND status = 'PENDING'
RETURNING id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, ledger_transaction_id, expires_at, resolved_at, metadata, created_at, updated_at;
