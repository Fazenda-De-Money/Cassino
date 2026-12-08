DROP TRIGGER IF EXISTS trg_ledger_tx_balanced_on_entry ON ledger_entries;
DROP TRIGGER IF EXISTS trg_ledger_tx_balanced_on_tx ON ledger_transactions;
DROP FUNCTION IF EXISTS verify_ledger_transaction_balanced();

DROP TRIGGER IF EXISTS trg_ledger_entries_same_xact ON ledger_entries;
DROP FUNCTION IF EXISTS enforce_same_xact_entry();

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON ledger_entries;
DROP TRIGGER IF EXISTS trg_ledger_transactions_immutable ON ledger_transactions;
DROP FUNCTION IF EXISTS forbid_mutation();

DROP TABLE IF EXISTS audit_events;
DROP TABLE IF EXISTS reconciliation_runs;
DROP TABLE IF EXISTS outbox_events;
DROP TABLE IF EXISTS idempotency_keys;
DROP TABLE IF EXISTS wallet_reservations;
DROP TABLE IF EXISTS ledger_entries;
DROP TABLE IF EXISTS ledger_transactions;
DROP TABLE IF EXISTS wallets;
DROP TABLE IF EXISTS accounts;
