-- name: CreateAccount :one
INSERT INTO accounts (
    id, code, name, account_type, currency, allow_negative, status, metadata
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8
)
RETURNING id, code, name, account_type, currency, allow_negative, status, metadata, created_at, updated_at;

-- name: GetAccountByCode :one
SELECT id, code, name, account_type, currency, allow_negative, status, metadata, created_at, updated_at
FROM accounts
WHERE code = $1;

-- name: CreateWallet :one
INSERT INTO wallets (
    id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, version, status
) VALUES (
    $1, $2, $3, $4, $5, 0, 0, 0, $6
)
RETURNING id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, posted_balance, version, status, created_at, updated_at;

-- name: GetWalletWithAccountByID :one
SELECT
    w.id, w.account_id, w.owner_id, w.owner_type, w.currency,
    w.available_balance, w.reserved_balance, w.posted_balance,
    w.version, w.status, w.created_at, w.updated_at,
    a.code AS account_code, a.account_type, a.allow_negative, a.status AS account_status
FROM wallets w
JOIN accounts a ON a.id = w.account_id
WHERE w.id = $1;

-- name: GetWalletWithAccountByOwner :one
SELECT
    w.id, w.account_id, w.owner_id, w.owner_type, w.currency,
    w.available_balance, w.reserved_balance, w.posted_balance,
    w.version, w.status, w.created_at, w.updated_at,
    a.code AS account_code, a.account_type, a.allow_negative, a.status AS account_status
FROM wallets w
JOIN accounts a ON a.id = w.account_id
WHERE w.owner_id = $1 AND w.currency = $2;

-- name: LockWalletsByIDs :many
SELECT
    w.id, w.account_id, w.owner_id, w.owner_type, w.currency,
    w.available_balance, w.reserved_balance, w.posted_balance,
    w.version, w.status, w.created_at, w.updated_at,
    a.code AS account_code, a.account_type, a.allow_negative, a.status AS account_status
FROM wallets w
JOIN accounts a ON a.id = w.account_id
WHERE w.id = ANY($1::uuid[])
ORDER BY w.id ASC
FOR NO KEY UPDATE OF w;

-- name: UpdateWalletBalances :one
UPDATE wallets
SET
    available_balance = $2,
    reserved_balance = $3,
    version = version + 1,
    updated_at = now()
WHERE id = $1
RETURNING id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, posted_balance, version, status, created_at, updated_at;

-- name: UpdateWalletBalancesBatch :batchone
UPDATE wallets
SET
    available_balance = $2,
    reserved_balance = $3,
    version = version + 1,
    updated_at = now()
WHERE id = $1
RETURNING id, posted_balance, version;
