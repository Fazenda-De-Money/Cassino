-- CORE_ZERO Financial Core Schema (PostgreSQL 17)
-- Todos os valores monetários fictícios são armazenados como BIGINT (int64) em unidades inteiras.

CREATE TABLE accounts (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
    currency TEXT NOT NULL DEFAULT 'FCRED',
    allow_negative BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE wallets (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL UNIQUE REFERENCES accounts(id),
    owner_id TEXT NOT NULL,
    owner_type TEXT NOT NULL CHECK (owner_type IN ('PLAYER', 'SYSTEM')),
    currency TEXT NOT NULL DEFAULT 'FCRED',
    available_balance BIGINT NOT NULL DEFAULT 0,
    reserved_balance BIGINT NOT NULL DEFAULT 0,
    posted_balance BIGINT GENERATED ALWAYS AS (available_balance + reserved_balance) STORED NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT wallets_owner_currency_uniq UNIQUE (owner_id, currency),
    CONSTRAINT wallets_reserved_non_negative CHECK (reserved_balance >= 0),
    CONSTRAINT wallets_player_available_non_negative CHECK (owner_type <> 'PLAYER' OR available_balance >= 0)
);

CREATE INDEX idx_wallets_owner ON wallets (owner_id, currency);
CREATE INDEX idx_wallets_account_id ON wallets (account_id);

CREATE TABLE ledger_transactions (
    id UUID PRIMARY KEY,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('CREDIT_GRANT', 'TRANSFER', 'RESERVATION_CAPTURE', 'REVERSAL')),
    reference_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    reversed_transaction_id UUID REFERENCES ledger_transactions(id),
    description TEXT NOT NULL DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_xact_id BIGINT NOT NULL DEFAULT (pg_current_xact_id()::text::bigint),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_ledger_transactions_reversed_uniq
    ON ledger_transactions (reversed_transaction_id)
    WHERE reversed_transaction_id IS NOT NULL;
CREATE INDEX idx_ledger_transactions_reference ON ledger_transactions (reference_id);
CREATE INDEX idx_ledger_transactions_created_at ON ledger_transactions (created_at DESC);

CREATE TABLE ledger_entries (
    id BIGSERIAL PRIMARY KEY,
    entry_uid UUID NOT NULL UNIQUE,
    transaction_id UUID NOT NULL REFERENCES ledger_transactions(id),
    account_id UUID NOT NULL REFERENCES accounts(id),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'FCRED',
    balance_after BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ledger_entries_tx_id ON ledger_entries (transaction_id);
CREATE INDEX idx_ledger_entries_wallet_cursor ON ledger_entries (wallet_id, id DESC);
CREATE INDEX idx_ledger_entries_account_id ON ledger_entries (account_id, id);

CREATE TABLE wallet_reservations (
    id UUID PRIMARY KEY,
    source_wallet_id UUID NOT NULL REFERENCES wallets(id),
    destination_wallet_id UUID NOT NULL REFERENCES wallets(id),
    amount BIGINT NOT NULL CHECK (amount > 0),
    captured_amount BIGINT NOT NULL DEFAULT 0 CHECK (captured_amount >= 0 AND captured_amount <= amount),
    currency TEXT NOT NULL DEFAULT 'FCRED',
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CAPTURED', 'RELEASED', 'EXPIRED')),
    reference_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    ledger_transaction_id UUID REFERENCES ledger_transactions(id),
    expires_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT wallet_reservations_distinct_wallets CHECK (source_wallet_id <> destination_wallet_id),
    CONSTRAINT wallet_reservations_state_coherence CHECK (
        (status = 'PENDING' AND resolved_at IS NULL AND captured_amount = 0 AND ledger_transaction_id IS NULL)
        OR (status = 'CAPTURED' AND resolved_at IS NOT NULL AND captured_amount > 0 AND ledger_transaction_id IS NOT NULL)
        OR (status IN ('RELEASED', 'EXPIRED') AND resolved_at IS NOT NULL AND captured_amount = 0 AND ledger_transaction_id IS NULL)
    )
);

CREATE INDEX idx_wallet_reservations_source_status ON wallet_reservations (source_wallet_id, status);
CREATE INDEX idx_wallet_reservations_pending_expires ON wallet_reservations (expires_at) WHERE status = 'PENDING';

CREATE TABLE idempotency_keys (
    operation TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED')),
    response_status INT NOT NULL DEFAULT 0,
    response_body JSONB NOT NULL DEFAULT '{}'::jsonb,
    resource_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
    PRIMARY KEY (operation, key)
);

CREATE INDEX idx_idempotency_keys_expires ON idempotency_keys (expires_at);

CREATE TABLE outbox_events (
    id BIGSERIAL PRIMARY KEY,
    event_uid UUID NOT NULL UNIQUE,
    aggregate_type TEXT NOT NULL,
    aggregate_id UUID NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    headers JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PUBLISHED', 'FAILED')),
    attempts INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_outbox_events_pending ON outbox_events (next_attempt_at, id) WHERE status IN ('PENDING', 'FAILED');
CREATE INDEX idx_outbox_events_aggregate ON outbox_events (aggregate_type, aggregate_id, id);

CREATE TABLE reconciliation_runs (
    id UUID PRIMARY KEY,
    status TEXT NOT NULL CHECK (status IN ('RUNNING', 'PASSED', 'FAILED')),
    wallets_checked BIGINT NOT NULL DEFAULT 0,
    transactions_checked BIGINT NOT NULL DEFAULT 0,
    reservations_checked BIGINT NOT NULL DEFAULT 0,
    total_debits BIGINT NOT NULL DEFAULT 0,
    total_credits BIGINT NOT NULL DEFAULT 0,
    discrepancy_count INT NOT NULL DEFAULT 0,
    discrepancies JSONB NOT NULL DEFAULT '[]'::jsonb,
    duration_ms BIGINT NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE INDEX idx_reconciliation_runs_started ON reconciliation_runs (started_at DESC);

CREATE TABLE audit_events (
    id BIGSERIAL PRIMARY KEY,
    event_uid UUID NOT NULL UNIQUE,
    actor_type TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL DEFAULT '',
    trace_id TEXT NOT NULL DEFAULT '',
    before_state JSONB,
    after_state JSONB NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_events_entity ON audit_events (entity_id, id DESC);
CREATE INDEX idx_audit_events_created_at ON audit_events (created_at DESC);

-- Triggers de imutabilidade e integridade contábil

CREATE OR REPLACE FUNCTION forbid_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'immutable table % cannot be modified via %', TG_TABLE_NAME, TG_OP
        USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_transactions_immutable
    BEFORE UPDATE OR DELETE ON ledger_transactions
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TRIGGER trg_ledger_entries_immutable
    BEFORE UPDATE OR DELETE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TRIGGER trg_audit_events_immutable
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE OR REPLACE FUNCTION enforce_same_xact_entry()
RETURNS TRIGGER AS $$
DECLARE
    tx_xact_id BIGINT;
BEGIN
    SELECT created_xact_id INTO tx_xact_id
    FROM ledger_transactions
    WHERE id = NEW.transaction_id;

    IF tx_xact_id IS NULL THEN
        RAISE EXCEPTION 'ledger_transaction % does not exist', NEW.transaction_id
            USING ERRCODE = '23503';
    END IF;

    IF tx_xact_id <> (pg_current_xact_id()::text::bigint) THEN
        RAISE EXCEPTION 'cannot append ledger_entry to already committed transaction %', NEW.transaction_id
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_entries_same_xact
    BEFORE INSERT ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION enforce_same_xact_entry();

CREATE OR REPLACE FUNCTION verify_ledger_transaction_balanced()
RETURNS TRIGGER AS $$
DECLARE
    target_tx_id UUID;
    entry_count INT;
    debit_sum NUMERIC;
    credit_sum NUMERIC;
    currency_count INT;
BEGIN
    IF TG_TABLE_NAME = 'ledger_transactions' THEN
        target_tx_id := NEW.id;
    ELSE
        target_tx_id := NEW.transaction_id;
    END IF;

    SELECT
        COUNT(*),
        COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0),
        COUNT(DISTINCT currency)
    INTO entry_count, debit_sum, credit_sum, currency_count
    FROM ledger_entries
    WHERE transaction_id = target_tx_id;

    IF entry_count < 2 THEN
        RAISE EXCEPTION 'ledger_transaction % must have at least 2 entries, got %', target_tx_id, entry_count
            USING ERRCODE = '23514';
    END IF;

    IF currency_count <> 1 THEN
        RAISE EXCEPTION 'ledger_transaction % must have single currency, got %', target_tx_id, currency_count
            USING ERRCODE = '23514';
    END IF;

    IF debit_sum <> credit_sum OR debit_sum <= 0 THEN
        RAISE EXCEPTION 'ledger_transaction % unbalanced: debits=% credits=%', target_tx_id, debit_sum, credit_sum
            USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_ledger_tx_balanced_on_tx
    AFTER INSERT ON ledger_transactions
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_ledger_transaction_balanced();

CREATE CONSTRAINT TRIGGER trg_ledger_tx_balanced_on_entry
    AFTER INSERT ON ledger_entries
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_ledger_transaction_balanced();
