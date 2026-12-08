-- CORE_ZERO Missão 06A (Experimental): Roles mínimos, search_path='' em triggers,
-- imutabilidade de identidade em wallets, revoked_tokens e contexto transacional fc_sec.
-- NÃO aplicar no PostgreSQL :5432 estável sem autorização explícita.

-- 1. Endurecer funções de trigger existentes (SECURITY INVOKER + SET search_path = '')
CREATE OR REPLACE FUNCTION public.forbid_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'immutable table % cannot be modified via %', TG_TABLE_NAME, TG_OP
        USING ERRCODE = '55000';
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_same_xact_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    tx_xact_id BIGINT;
BEGIN
    SELECT created_xact_id INTO tx_xact_id
    FROM public.ledger_transactions
    WHERE id = NEW.transaction_id;

    IF tx_xact_id IS NULL THEN
        RAISE EXCEPTION 'ledger_transaction % does not exist', NEW.transaction_id
            USING ERRCODE = '23503';
    END IF;

    IF tx_xact_id <> (pg_catalog.pg_current_xact_id()::text::bigint) THEN
        RAISE EXCEPTION 'cannot append ledger_entry to already committed transaction %', NEW.transaction_id
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_ledger_transaction_balanced()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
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
    FROM public.ledger_entries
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
$$;

-- 2. Proteger imutabilidade de owner_id / owner_type / account_id / currency em wallets
CREATE OR REPLACE FUNCTION public.guard_wallet_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.owner_type IS DISTINCT FROM OLD.owner_type
       OR NEW.account_id IS DISTINCT FROM OLD.account_id
       OR NEW.currency IS DISTINCT FROM OLD.currency THEN
        RAISE EXCEPTION 'wallet identity columns are immutable' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallets_identity_immutable ON public.wallets;
CREATE TRIGGER trg_wallets_identity_immutable
    BEFORE UPDATE ON public.wallets
    FOR EACH ROW EXECUTE FUNCTION public.guard_wallet_identity();

-- 3. Tabela autoritativa de revogação de JWTs por JTI (não depender apenas de Redis)
CREATE TABLE IF NOT EXISTS public.revoked_tokens (
    jti TEXT PRIMARY KEY,
    subject TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    revoked_by TEXT NOT NULL DEFAULT '',
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON public.revoked_tokens (expires_at);

-- 4. Schema e funções de contexto transacional estrito (SET LOCAL via set_config(..., true))
CREATE SCHEMA IF NOT EXISTS fc_sec;

CREATE OR REPLACE FUNCTION fc_sec.current_actor_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT CASE pg_catalog.current_setting('app.actor_role', true)
        WHEN 'player' THEN 'player'
        WHEN 'service' THEN 'service'
        WHEN 'payout_service' THEN 'payout_service'
        WHEN 'admin' THEN 'admin'
        WHEN 'auditor' THEN 'auditor'
        WHEN 'reconciler' THEN 'reconciler'
        WHEN 'system' THEN 'system'
        ELSE NULL
    END;
$$;

CREATE OR REPLACE FUNCTION fc_sec.current_actor_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), '');
$$;

CREATE OR REPLACE FUNCTION fc_sec.set_tx_context(p_actor_role TEXT, p_actor_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF p_actor_role NOT IN ('player', 'service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system') THEN
        RAISE EXCEPTION 'invalid app.actor_role: %', p_actor_role USING ERRCODE = '22023';
    END IF;
    IF p_actor_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_id)) = 0 OR pg_catalog.length(p_actor_id) > 64 THEN
        RAISE EXCEPTION 'invalid app.actor_id' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_catalog.set_config('app.actor_role', p_actor_role, true);
    PERFORM pg_catalog.set_config('app.actor_id', p_actor_id, true);
END;
$$;

-- 5. Provisionar roles de menor privilégio, transferir ownership para cz_fc_owner e aplicar GRANTs mínimos
DO $$
DECLARE
    can_manage_roles BOOLEAN;
    v_role TEXT;
    v_lab_pass TEXT := 'cz-fc-06a-local-scram';
BEGIN
    SELECT (rolsuper OR rolcreaterole) INTO can_manage_roles
    FROM pg_roles
    WHERE rolname = current_user;

    IF can_manage_roles THEN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
            CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
        END IF;
        FOREACH v_role IN ARRAY ARRAY['cz_fc_migrator', 'cz_fc_runtime', 'cz_fc_auditor', 'cz_fc_reconciler']
        LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
                EXECUTE format(
                    'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
                    v_role, v_lab_pass
                );
            END IF;
        END LOOP;
        ALTER ROLE cz_fc_migrator INHERIT;
        GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE;
        GRANT USAGE ON SCHEMA public TO cz_fc_migrator;
        GRANT ALL ON TABLE public.schema_migrations TO cz_fc_migrator;
    END IF;
END
$$;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
        ALTER SCHEMA fc_sec OWNER TO cz_fc_owner;
        FOREACH tbl IN ARRAY ARRAY[
            'accounts', 'wallets', 'ledger_transactions', 'ledger_entries',
            'wallet_reservations', 'idempotency_keys', 'outbox_events',
            'reconciliation_runs', 'audit_events', 'revoked_tokens', 'schema_migrations'
        ]
        LOOP
            EXECUTE format('ALTER TABLE public.%I OWNER TO cz_fc_owner', tbl);
        END LOOP;
        ALTER FUNCTION public.forbid_mutation() OWNER TO cz_fc_owner;
        ALTER FUNCTION public.enforce_same_xact_entry() OWNER TO cz_fc_owner;
        ALTER FUNCTION public.verify_ledger_transaction_balanced() OWNER TO cz_fc_owner;
        ALTER FUNCTION public.guard_wallet_identity() OWNER TO cz_fc_owner;
        ALTER FUNCTION fc_sec.current_actor_role() OWNER TO cz_fc_owner;
        ALTER FUNCTION fc_sec.current_actor_id() OWNER TO cz_fc_owner;
        ALTER FUNCTION fc_sec.set_tx_context(TEXT, TEXT) OWNER TO cz_fc_owner;
    END IF;
END
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper) THEN
        EXECUTE 'REVOKE CREATE ON SCHEMA public FROM PUBLIC';
    END IF;
END
$$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA fc_sec FROM PUBLIC;

GRANT USAGE ON SCHEMA public, fc_sec TO cz_fc_runtime, cz_fc_auditor, cz_fc_reconciler;
GRANT EXECUTE ON FUNCTION fc_sec.current_actor_role(), fc_sec.current_actor_id(), fc_sec.set_tx_context(TEXT, TEXT)
    TO cz_fc_runtime, cz_fc_auditor, cz_fc_reconciler;

-- Runtime operacional: privilégios por tabela e coluna (zero DDL, zero schema_migrations, zero DELETE em ledger/audit)
GRANT SELECT, INSERT ON public.accounts TO cz_fc_runtime;
GRANT UPDATE (status, metadata, updated_at) ON public.accounts TO cz_fc_runtime;
GRANT SELECT, INSERT ON public.wallets TO cz_fc_runtime;
GRANT UPDATE (available_balance, reserved_balance, version, status, updated_at) ON public.wallets TO cz_fc_runtime;
GRANT SELECT, INSERT ON public.ledger_transactions, public.ledger_entries, public.reconciliation_runs, public.audit_events TO cz_fc_runtime;
GRANT SELECT, INSERT ON public.wallet_reservations TO cz_fc_runtime;
GRANT UPDATE (captured_amount, status, ledger_transaction_id, resolved_at, metadata, updated_at) ON public.wallet_reservations TO cz_fc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.idempotency_keys TO cz_fc_runtime;
GRANT SELECT, INSERT, UPDATE ON public.outbox_events TO cz_fc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.revoked_tokens TO cz_fc_runtime;
GRANT USAGE, SELECT ON SEQUENCE public.ledger_entries_id_seq, public.outbox_events_id_seq, public.audit_events_id_seq TO cz_fc_runtime;

-- Auditor (somente leitura)
GRANT SELECT ON public.accounts, public.wallets, public.ledger_transactions, public.ledger_entries,
    public.reconciliation_runs, public.audit_events, public.outbox_events, public.revoked_tokens TO cz_fc_auditor;

-- Reconciliador (leitura contábil + registro apenas de runs/outbox/audit)
GRANT SELECT ON public.accounts, public.wallets, public.ledger_transactions, public.ledger_entries,
    public.wallet_reservations, public.reconciliation_runs TO cz_fc_reconciler;
GRANT INSERT ON public.reconciliation_runs, public.outbox_events, public.audit_events TO cz_fc_reconciler;
GRANT USAGE, SELECT ON SEQUENCE public.outbox_events_id_seq, public.audit_events_id_seq TO cz_fc_reconciler;
