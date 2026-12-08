-- name: InsertReconciliationRun :one
INSERT INTO reconciliation_runs (
    id, status, wallets_checked, transactions_checked, reservations_checked,
    total_debits, total_credits, discrepancy_count, discrepancies, duration_ms, started_at, finished_at
) VALUES (
    $1, $2, $3, $4, $5,
    $6, $7, $8, $9, $10, $11, $12
)
RETURNING id, status, wallets_checked, transactions_checked, reservations_checked, total_debits, total_credits, discrepancy_count, discrepancies, duration_ms, started_at, finished_at;

-- name: GetReconciliationRunByID :one
SELECT id, status, wallets_checked, transactions_checked, reservations_checked, total_debits, total_credits, discrepancy_count, discrepancies, duration_ms, started_at, finished_at
FROM reconciliation_runs
WHERE id = $1;

-- name: ListRecentReconciliationRuns :many
SELECT id, status, wallets_checked, transactions_checked, reservations_checked, total_debits, total_credits, discrepancy_count, discrepancies, duration_ms, started_at, finished_at
FROM reconciliation_runs
ORDER BY started_at DESC
LIMIT $1;

-- name: GetLedgerGlobalTotals :one
SELECT
    COUNT(*)::bigint AS transactions_checked,
    COALESCE((SELECT SUM(amount) FROM ledger_entries WHERE direction = 'DEBIT'), 0)::bigint AS total_debits,
    COALESCE((SELECT SUM(amount) FROM ledger_entries WHERE direction = 'CREDIT'), 0)::bigint AS total_credits
FROM ledger_transactions;

-- name: FindUnbalancedTransactions :many
SELECT
    t.id AS transaction_id,
    COUNT(e.id)::bigint AS entry_count,
    COALESCE(SUM(CASE WHEN e.direction = 'DEBIT' THEN e.amount ELSE 0 END), 0)::bigint AS debit_sum,
    COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE 0 END), 0)::bigint AS credit_sum
FROM ledger_transactions t
LEFT JOIN ledger_entries e ON e.transaction_id = t.id
GROUP BY t.id
HAVING COUNT(e.id) < 2
    OR COALESCE(SUM(CASE WHEN e.direction = 'DEBIT' THEN e.amount ELSE 0 END), 0) <> COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE 0 END), 0);

-- name: ReconcileWalletSnapshots :many
WITH entry_agg AS (
    SELECT
        e.account_id,
        COALESCE(SUM(CASE WHEN e.direction = 'DEBIT' THEN e.amount ELSE 0 END), 0)::bigint AS debits,
        COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE 0 END), 0)::bigint AS credits
    FROM ledger_entries e
    GROUP BY e.account_id
),
pending_res AS (
    SELECT
        r.source_wallet_id,
        COALESCE(SUM(r.amount), 0)::bigint AS pending_sum
    FROM wallet_reservations r
    WHERE r.status = 'PENDING'
    GROUP BY r.source_wallet_id
)
SELECT
    w.id AS wallet_id,
    w.owner_type,
    a.account_type,
    w.available_balance,
    w.reserved_balance,
    w.posted_balance,
    (CASE
        WHEN a.account_type IN ('LIABILITY', 'EQUITY', 'REVENUE')
        THEN COALESCE(ea.credits, 0) - COALESCE(ea.debits, 0)
        ELSE COALESCE(ea.debits, 0) - COALESCE(ea.credits, 0)
    END)::bigint AS expected_posted_balance,
    COALESCE(pr.pending_sum, 0)::bigint AS expected_reserved_balance
FROM wallets w
JOIN accounts a ON a.id = w.account_id
LEFT JOIN entry_agg ea ON ea.account_id = w.account_id
LEFT JOIN pending_res pr ON pr.source_wallet_id = w.id
ORDER BY w.id ASC;

-- name: CountReservationsTotal :one
SELECT COUNT(*)::bigint AS reservations_checked FROM wallet_reservations;

-- name: FindInvalidCapturedReservations :many
SELECT id, status, captured_amount, ledger_transaction_id
FROM wallet_reservations
WHERE status = 'CAPTURED' AND (ledger_transaction_id IS NULL OR captured_amount <= 0);
