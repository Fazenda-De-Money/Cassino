CREATE CONSTRAINT TRIGGER trg_ledger_tx_balanced_on_entry
    AFTER INSERT ON ledger_entries
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_ledger_transaction_balanced();

ALTER TABLE wallets SET (fillfactor = 100);

CREATE INDEX IF NOT EXISTS idx_wallets_account_id ON wallets (account_id);
CREATE INDEX IF NOT EXISTS idx_wallets_owner ON wallets (owner_id, currency);
