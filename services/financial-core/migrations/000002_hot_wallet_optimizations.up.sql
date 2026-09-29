-- Otimizações físicas para carteiras quentes preservando integralmente ACID, imutabilidade e partidas dobradas.

-- 1. Remover índices redundantes em wallets (já cobertos por wallets_owner_currency_uniq e wallets_account_id_key).
DROP INDEX IF EXISTS idx_wallets_owner;
DROP INDEX IF EXISTS idx_wallets_account_id;

-- 2. Reservar espaço livre nas páginas de wallets para PostgreSQL HOT updates em carteiras quentes.
ALTER TABLE wallets SET (fillfactor = 70);

-- 3. Eliminar disparo redundante da verificação em ledger_entries;
-- trg_ledger_tx_balanced_on_tx (DEFERRABLE INITIALLY DEFERRED) continua validando 100% das transações no COMMIT,
-- e trg_ledger_entries_same_xact continua bloqueando inserções tardias em transações já commitadas.
DROP TRIGGER IF EXISTS trg_ledger_tx_balanced_on_entry ON ledger_entries;
