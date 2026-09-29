-- name: InsertLedgerTransaction :one
INSERT INTO ledger_transactions (
    id, transaction_type, reference_id, idempotency_key, reversed_transaction_id, description, metadata
) VALUES (
    $1, $2, $3, $4, $5, $6, $7
)
RETURNING id, transaction_type, reference_id, idempotency_key, reversed_transaction_id, description, metadata, created_xact_id, created_at;

-- name: InsertLedgerEntry :one
INSERT INTO ledger_entries (
    entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8
)
RETURNING id, entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after, created_at;

-- name: InsertLedgerEntryBatch :batchone
INSERT INTO ledger_entries (
    entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8
)
RETURNING id, entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after, created_at;

-- name: GetLedgerTransactionByID :one
SELECT id, transaction_type, reference_id, idempotency_key, reversed_transaction_id, description, metadata, created_xact_id, created_at
FROM ledger_transactions
WHERE id = $1;

-- name: GetReversalForTransaction :one
SELECT id, transaction_type, reference_id, idempotency_key, reversed_transaction_id, description, metadata, created_xact_id, created_at
FROM ledger_transactions
WHERE reversed_transaction_id = $1;

-- name: ListLedgerEntriesByTransaction :many
SELECT id, entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after, created_at
FROM ledger_entries
WHERE transaction_id = $1
ORDER BY id ASC;

-- name: ListWalletEntriesFirstPage :many
SELECT
    e.id, e.entry_uid, e.transaction_id, e.account_id, e.wallet_id,
    e.direction, e.amount, e.currency, e.balance_after, e.created_at,
    t.transaction_type, t.reference_id, t.description
FROM ledger_entries e
JOIN ledger_transactions t ON t.id = e.transaction_id
WHERE e.wallet_id = $1
ORDER BY e.id DESC
LIMIT $2;

-- name: ListWalletEntriesBeforeCursor :many
SELECT
    e.id, e.entry_uid, e.transaction_id, e.account_id, e.wallet_id,
    e.direction, e.amount, e.currency, e.balance_after, e.created_at,
    t.transaction_type, t.reference_id, t.description
FROM ledger_entries e
JOIN ledger_transactions t ON t.id = e.transaction_id
WHERE e.wallet_id = $1 AND e.id < $2
ORDER BY e.id DESC
LIMIT $3;
