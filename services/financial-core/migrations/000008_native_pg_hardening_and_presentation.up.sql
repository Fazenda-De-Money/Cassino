-- CORE_ZERO Missão 15A: Hardening nativo de roles PostgreSQL, default privileges e schema presentation.
-- Preserva 100% as 10 tabelas e 40 políticas RLS do schema public; não cria funções novas em public/fc_sec.

-- 1. Roles nativas idempotentes (somente quando current_user pode gerenciar roles)
DO $$
DECLARE
    can_manage_roles BOOLEAN := FALSE;
    v_role TEXT;
    v_local_pass TEXT := 'cz-fc-15a1-local-scram';
BEGIN
    SELECT (rolsuper OR rolcreaterole) INTO can_manage_roles
    FROM pg_roles
    WHERE rolname = current_user;

    IF COALESCE(can_manage_roles, FALSE) THEN
        FOREACH v_role IN ARRAY ARRAY['cz_fc_readonly', 'cz_fc_backup', 'cz_fc_monitor']
        LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
                EXECUTE format(
                    'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
                    v_role, v_local_pass
                );
            END IF;
        END LOOP;

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor')
           AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_monitor') THEN
            EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
        END IF;
    END IF;
END
$$;

-- 2. Schema presentation isolado e ownership transferido para cz_fc_owner
CREATE SCHEMA IF NOT EXISTS presentation;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner')
       AND (
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
           OR pg_has_role(current_user, 'cz_fc_owner', 'MEMBER')
       ) THEN
        EXECUTE 'ALTER SCHEMA presentation OWNER TO cz_fc_owner';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_migrator') THEN
        EXECUTE 'GRANT USAGE, CREATE ON SCHEMA presentation TO cz_fc_migrator';
    END IF;
END
$$;

REVOKE ALL ON SCHEMA presentation FROM PUBLIC;

-- 3. Endurecer ALTER DEFAULT PRIVILEGES para cz_fc_owner e cz_fc_migrator
DO $$
DECLARE
    v_role TEXT;
    v_schema TEXT;
    v_ext_role TEXT;
BEGIN
    FOREACH v_role IN ARRAY ARRAY['cz_fc_owner', 'cz_fc_migrator']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role)
           AND pg_has_role(current_user, v_role, 'MEMBER') THEN
            FOREACH v_schema IN ARRAY ARRAY['public', 'fc_sec', 'presentation']
            LOOP
                IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = v_schema) THEN
                    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON TABLES FROM PUBLIC', v_role, v_schema);
                    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM PUBLIC', v_role, v_schema);
                    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON FUNCTIONS FROM PUBLIC', v_role, v_schema);

                    FOREACH v_ext_role IN ARRAY ARRAY['anon', 'authenticated']
                    LOOP
                        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_ext_role) THEN
                            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', v_role, v_schema, v_ext_role);
                            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', v_role, v_schema, v_ext_role);
                            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I REVOKE ALL ON FUNCTIONS FROM %I', v_role, v_schema, v_ext_role);
                        END IF;
                    END LOOP;
                END IF;
            END LOOP;
        END IF;
    END LOOP;
END
$$;

-- 4. Tabelas do catálogo experimental de apresentação (totalmente isoladas do CATALOG_V1 congelado)
CREATE TABLE IF NOT EXISTS presentation.demo_catalog_entries (
    id UUID PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    version TEXT NOT NULL DEFAULT '1.0.0',
    availability TEXT NOT NULL DEFAULT 'EXPERIMENTAL' CHECK (availability IN ('EXPERIMENTAL', 'AVAILABLE', 'DISABLED')),
    local_route TEXT NOT NULL CHECK (local_route LIKE '/%' AND position('..' in local_route) = 0),
    thumbnail_path TEXT NOT NULL DEFAULT '' CHECK (thumbnail_path = '' OR (thumbnail_path NOT LIKE '/%' AND position('..' in thumbnail_path) = 0)),
    visual_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    asset_version TEXT NOT NULL DEFAULT '1',
    provenance TEXT NOT NULL DEFAULT 'ORIGINAL',
    license_status TEXT NOT NULL DEFAULT 'INTERNAL_SYNTHETIC' CHECK (license_status IN ('INTERNAL_SYNTHETIC', 'MIT', 'APACHE_2', 'BSD_3', 'SIL_OFL_1_1', 'RESTRICTED_REFERENCE')),
    a11y_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_catalog_v1 BOOLEAN NOT NULL DEFAULT FALSE CHECK (is_catalog_v1 = FALSE),
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE IF NOT EXISTS presentation.asset_references (
    id UUID PRIMARY KEY,
    demo_entry_id UUID NOT NULL REFERENCES presentation.demo_catalog_entries(id) ON DELETE RESTRICT,
    asset_key TEXT NOT NULL,
    asset_kind TEXT NOT NULL CHECK (asset_kind IN ('image', 'spritesheet', 'texture', 'audio', 'video', 'font', 'model_3d')),
    relative_path TEXT NOT NULL CHECK (relative_path <> '' AND relative_path NOT LIKE '/%' AND position('..' in relative_path) = 0),
    sha256_hex TEXT NOT NULL CHECK (sha256_hex ~ '^[0-9a-f]{64}$'),
    byte_size BIGINT NOT NULL CHECK (byte_size > 0),
    asset_version TEXT NOT NULL DEFAULT '1',
    license_name TEXT NOT NULL DEFAULT 'INTERNAL_SYNTHETIC',
    provenance TEXT NOT NULL DEFAULT 'ORIGINAL',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT asset_references_entry_key_ver_uniq UNIQUE (demo_entry_id, asset_key, asset_version)
);

CREATE INDEX IF NOT EXISTS idx_asset_references_demo_entry
    ON presentation.asset_references (demo_entry_id);

-- 5. Ownership, revogação de PUBLIC e ENABLE + FORCE ROW LEVEL SECURITY
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner')
       AND (
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
           OR pg_has_role(current_user, 'cz_fc_owner', 'MEMBER')
       ) THEN
        EXECUTE 'ALTER TABLE presentation.demo_catalog_entries OWNER TO cz_fc_owner';
        EXECUTE 'ALTER TABLE presentation.asset_references OWNER TO cz_fc_owner';
    END IF;
END
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA presentation FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA presentation FROM PUBLIC;

ALTER TABLE presentation.demo_catalog_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE presentation.demo_catalog_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE presentation.asset_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE presentation.asset_references FORCE ROW LEVEL SECURITY;

-- 6. 8 políticas RLS inline (sem chamar fc_sec.* nas expressões)
DO $$
DECLARE
    v_select_roles TEXT := '';
    v_role TEXT;
BEGIN
    FOREACH v_role IN ARRAY ARRAY['cz_fc_runtime', 'cz_fc_auditor', 'cz_fc_readonly']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            IF v_select_roles <> '' THEN
                v_select_roles := v_select_roles || ', ';
            END IF;
            v_select_roles := v_select_roles || quote_ident(v_role);
        END IF;
    END LOOP;

    EXECUTE 'DROP POLICY IF EXISTS fc_pres_demo_select ON presentation.demo_catalog_entries';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_demo_insert ON presentation.demo_catalog_entries';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_demo_update ON presentation.demo_catalog_entries';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_demo_delete ON presentation.demo_catalog_entries';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_asset_select ON presentation.asset_references';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_asset_insert ON presentation.asset_references';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_asset_update ON presentation.asset_references';
    EXECUTE 'DROP POLICY IF EXISTS fc_pres_asset_delete ON presentation.asset_references';

    IF v_select_roles <> '' THEN
        EXECUTE format(
            'CREATE POLICY fc_pres_demo_select ON presentation.demo_catalog_entries FOR SELECT TO %s USING ((SELECT pg_catalog.current_setting(''app.actor_role'', true)) IN (''player'', ''service'', ''payout_service'', ''admin'', ''auditor'', ''reconciler'', ''system'', ''readonly''))',
            v_select_roles
        );
        EXECUTE format(
            'CREATE POLICY fc_pres_asset_select ON presentation.asset_references FOR SELECT TO %s USING ((SELECT pg_catalog.current_setting(''app.actor_role'', true)) IN (''player'', ''service'', ''payout_service'', ''admin'', ''auditor'', ''reconciler'', ''system'', ''readonly''))',
            v_select_roles
        );
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_runtime') THEN
        CREATE POLICY fc_pres_demo_insert ON presentation.demo_catalog_entries FOR INSERT TO cz_fc_runtime
            WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
        CREATE POLICY fc_pres_demo_update ON presentation.demo_catalog_entries FOR UPDATE TO cz_fc_runtime
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'))
            WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
        CREATE POLICY fc_pres_demo_delete ON presentation.demo_catalog_entries FOR DELETE TO cz_fc_runtime
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));

        CREATE POLICY fc_pres_asset_insert ON presentation.asset_references FOR INSERT TO cz_fc_runtime
            WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
        CREATE POLICY fc_pres_asset_update ON presentation.asset_references FOR UPDATE TO cz_fc_runtime
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'))
            WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
        CREATE POLICY fc_pres_asset_delete ON presentation.asset_references FOR DELETE TO cz_fc_runtime
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
    END IF;
END
$$;

-- 7. GRANTs mínimos e isolamento PostgREST
DO $$
DECLARE
    v_ext TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_readonly') THEN
        GRANT USAGE ON SCHEMA public, presentation TO cz_fc_readonly;
        GRANT SELECT ON
            public.accounts,
            public.wallets,
            public.ledger_transactions,
            public.ledger_entries,
            public.wallet_reservations,
            public.reconciliation_runs,
            public.outbox_events,
            presentation.demo_catalog_entries,
            presentation.asset_references
            TO cz_fc_readonly;
        IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'fc_sec') THEN
            GRANT USAGE ON SCHEMA fc_sec TO cz_fc_readonly;
            GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA fc_sec TO cz_fc_readonly;
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_backup') THEN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
           OR EXISTS (
               SELECT 1
               FROM pg_database d
               JOIN pg_roles r ON r.oid = d.datdba
               WHERE d.datname = current_database()
                 AND pg_has_role(current_user, r.rolname, 'MEMBER')
           ) THEN
            EXECUTE format('GRANT CONNECT ON DATABASE %I TO cz_fc_backup', current_database());
        END IF;

        GRANT USAGE ON SCHEMA public, presentation TO cz_fc_backup;
        IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'fc_sec') THEN
            GRANT USAGE ON SCHEMA fc_sec TO cz_fc_backup;
        END IF;
        GRANT SELECT ON
            public.accounts,
            public.wallets,
            public.ledger_transactions,
            public.ledger_entries,
            public.wallet_reservations,
            public.idempotency_keys,
            public.outbox_events,
            public.reconciliation_runs,
            public.audit_events,
            public.revoked_tokens,
            presentation.demo_catalog_entries,
            presentation.asset_references
            TO cz_fc_backup;
        GRANT SELECT ON SEQUENCE
            public.ledger_entries_id_seq,
            public.outbox_events_id_seq,
            public.audit_events_id_seq
            TO cz_fc_backup;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_runtime') THEN
        GRANT USAGE ON SCHEMA presentation TO cz_fc_runtime;
        GRANT SELECT, INSERT, UPDATE, DELETE ON
            presentation.demo_catalog_entries,
            presentation.asset_references
            TO cz_fc_runtime;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_auditor') THEN
        GRANT USAGE ON SCHEMA presentation TO cz_fc_auditor;
        GRANT SELECT ON
            presentation.demo_catalog_entries,
            presentation.asset_references
            TO cz_fc_auditor;
    END IF;

    FOREACH v_ext IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_ext) THEN
            EXECUTE format('REVOKE ALL ON SCHEMA presentation FROM %I', v_ext);
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA presentation FROM %I', v_ext);
        END IF;
    END LOOP;
END
$$;
