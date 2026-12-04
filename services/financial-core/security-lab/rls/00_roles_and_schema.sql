-- CORE_ZERO Missão 05B: Laboratório PostgreSQL 17 Isolado (Schema, Roles e Grants)
-- Executar apenas na instância isolada (127.0.0.1:5435 / corezero_sec_lab).

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

DO $$
DECLARE
    v_role TEXT;
    v_lab_pass TEXT := 'cz-lab-scram-05b-local';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_owner') THEN
        CREATE ROLE cz_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;
    FOREACH v_role IN ARRAY ARRAY[
        'cz_app_runtime',
        'cz_ledger_writer',
        'cz_auditor_ro',
        'cz_support_ro',
        'cz_backup_ro',
        'cz_lab_owner_probe'
    ]
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
                v_role,
                v_lab_pass
            );
        END IF;
    END LOOP;
    GRANT cz_owner TO cz_lab_owner_probe;
END
$$;

CREATE SCHEMA IF NOT EXISTS sec_app AUTHORIZATION cz_owner;
CREATE SCHEMA IF NOT EXISTS sec_lab AUTHORIZATION cz_owner;

REVOKE ALL ON SCHEMA sec_app FROM PUBLIC;
REVOKE ALL ON SCHEMA sec_lab FROM PUBLIC;

GRANT USAGE ON SCHEMA sec_app TO cz_app_runtime, cz_ledger_writer, cz_auditor_ro, cz_support_ro, cz_lab_owner_probe;
GRANT USAGE ON SCHEMA sec_lab TO cz_app_runtime, cz_ledger_writer, cz_auditor_ro, cz_support_ro, cz_backup_ro, cz_lab_owner_probe;

SET LOCAL ROLE cz_owner;

CREATE TABLE sec_lab.player_profiles (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    account_role TEXT NOT NULL DEFAULT 'PLAYER'
        CHECK (account_role IN ('PLAYER', 'SUPPORT', 'OPERATOR', 'AUDITOR', 'ACCESS_ADMIN')),
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED', 'SELF_EXCLUDED', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_player_profiles_owner ON sec_lab.player_profiles (owner_id);

CREATE TABLE sec_lab.player_preferences (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL UNIQUE REFERENCES sec_lab.player_profiles(owner_id),
    theme TEXT NOT NULL DEFAULT 'emerald-dark' CHECK (theme IN ('emerald-dark', 'emerald-light')),
    sound_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
    text_scale TEXT NOT NULL DEFAULT 'md' CHECK (text_scale IN ('sm', 'md', 'lg')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_player_preferences_owner ON sec_lab.player_preferences (owner_id);

CREATE TABLE sec_lab.player_history (
    id BIGSERIAL PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES sec_lab.player_profiles(owner_id),
    model_id TEXT NOT NULL CHECK (model_id IN ('coinflip', 'dice', 'roulette_eu', 'slots_3x1')),
    stake_minor BIGINT NOT NULL CHECK (stake_minor > 0),
    payout_minor BIGINT NOT NULL CHECK (payout_minor >= 0),
    outcome TEXT NOT NULL CHECK (outcome IN ('WIN', 'LOSS', 'DRAW')),
    correlation_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_player_history_owner ON sec_lab.player_history (owner_id, id DESC);

CREATE TABLE sec_lab.test_sessions (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES sec_lab.player_profiles(owner_id),
    audience TEXT NOT NULL CHECK (audience IN ('core-zero-player-bff', 'core-zero-admin-api')),
    host_origin TEXT NOT NULL CHECK (host_origin IN ('player.localhost', 'admin.localhost')),
    token_jti TEXT NOT NULL UNIQUE,
    mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_test_sessions_owner_aud ON sec_lab.test_sessions (owner_id, audience);

CREATE TABLE sec_lab.admin_records (
    id UUID PRIMARY KEY,
    record_type TEXT NOT NULL CHECK (record_type IN ('SUPPORT_NOTE', 'CATALOG_GOVERNANCE', 'ROLE_CHANGE_APPROVAL')),
    target_owner_id TEXT REFERENCES sec_lab.player_profiles(owner_id),
    created_by TEXT NOT NULL,
    created_by_role TEXT NOT NULL CHECK (created_by_role IN ('SUPPORT', 'OPERATOR', 'ACCESS_ADMIN')),
    justification TEXT NOT NULL CHECK (length(trim(justification)) >= 8),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_admin_records_target ON sec_lab.admin_records (target_owner_id, created_at DESC);

CREATE TABLE sec_lab.lab_wallets (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL UNIQUE,
    owner_type TEXT NOT NULL CHECK (owner_type IN ('PLAYER', 'SYSTEM')),
    currency TEXT NOT NULL DEFAULT 'FCRED' CHECK (currency = 'FCRED'),
    available_balance BIGINT NOT NULL DEFAULT 0,
    reserved_balance BIGINT NOT NULL DEFAULT 0,
    posted_balance BIGINT GENERATED ALWAYS AS (available_balance + reserved_balance) STORED NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lab_wallets_reserved_non_neg CHECK (reserved_balance >= 0),
    CONSTRAINT lab_wallets_player_avail_non_neg CHECK (owner_type <> 'PLAYER' OR available_balance >= 0)
);
CREATE INDEX idx_sec_lab_wallets_owner ON sec_lab.lab_wallets (owner_id);

CREATE TABLE sec_lab.lab_ledger_entries (
    id BIGSERIAL PRIMARY KEY,
    tx_id UUID NOT NULL,
    wallet_id UUID NOT NULL REFERENCES sec_lab.lab_wallets(id),
    owner_id TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'FCRED' CHECK (currency = 'FCRED'),
    balance_after BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_lab_ledger_owner ON sec_lab.lab_ledger_entries (owner_id, id DESC);

CREATE TABLE sec_lab.lab_audit_events (
    id BIGSERIAL PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'DENIED', 'ERROR')),
    correlation_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sec_lab_audit_actor ON sec_lab.lab_audit_events (actor_id, id DESC);

CREATE VIEW sec_lab.v_support_player_summary
WITH (security_invoker = true) AS
SELECT owner_id, display_name, account_role, status, updated_at
FROM sec_lab.player_profiles;

RESET ROLE;

-- Revogar tudo de PUBLIC e conceder privilégios mínimos ANTES de ENABLE RLS
REVOKE ALL ON ALL TABLES IN SCHEMA sec_lab FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA sec_lab FROM PUBLIC;

-- Runtime BFF/Conta: zero escrita em ledger/histórico/auditoria; sem UPDATE em owner_id ou account_role
GRANT SELECT, INSERT ON sec_lab.player_profiles TO cz_app_runtime;
GRANT UPDATE (display_name, updated_at) ON sec_lab.player_profiles TO cz_app_runtime;

GRANT SELECT, INSERT ON sec_lab.player_preferences TO cz_app_runtime;
GRANT UPDATE (theme, sound_enabled, reduced_motion, text_scale, updated_at) ON sec_lab.player_preferences TO cz_app_runtime;

GRANT SELECT ON sec_lab.player_history, sec_lab.lab_wallets, sec_lab.lab_ledger_entries, sec_lab.lab_audit_events TO cz_app_runtime;
GRANT SELECT, INSERT ON sec_lab.test_sessions, sec_lab.admin_records TO cz_app_runtime;
GRANT UPDATE (revoked_at) ON sec_lab.test_sessions TO cz_app_runtime;
GRANT SELECT ON sec_lab.v_support_player_summary TO cz_app_runtime;

-- Financial Core interno (serviço dedicado de ledger)
GRANT SELECT, INSERT ON sec_lab.lab_wallets TO cz_ledger_writer;
GRANT UPDATE (available_balance, reserved_balance, status, updated_at) ON sec_lab.lab_wallets TO cz_ledger_writer;
GRANT SELECT, INSERT ON sec_lab.lab_ledger_entries, sec_lab.player_history, sec_lab.lab_audit_events TO cz_ledger_writer;
GRANT SELECT ON sec_lab.player_profiles TO cz_ledger_writer;
GRANT USAGE, SELECT ON SEQUENCE sec_lab.lab_ledger_entries_id_seq, sec_lab.player_history_id_seq, sec_lab.lab_audit_events_id_seq TO cz_ledger_writer;

-- Auditor, Suporte e Backup (somente leitura)
GRANT SELECT ON sec_lab.admin_records, sec_lab.lab_audit_events, sec_lab.lab_wallets, sec_lab.lab_ledger_entries, sec_lab.player_history, sec_lab.test_sessions, sec_lab.player_profiles TO cz_auditor_ro;
GRANT SELECT ON sec_lab.v_support_player_summary, sec_lab.player_profiles, sec_lab.test_sessions, sec_lab.player_history, sec_lab.lab_wallets TO cz_support_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA sec_lab TO cz_backup_ro;
