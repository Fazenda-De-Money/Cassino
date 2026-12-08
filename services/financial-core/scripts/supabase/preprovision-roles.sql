-- Bootstrap único de roles para Supabase PostgreSQL (executado pela role administrativa postgres, sem rolsuper).
-- Uso:
--   psql "$SUPABASE_ADMIN_URL" -v ON_ERROR_STOP=1 \
--     -v cz_migrator_pass="..." -v cz_runtime_pass="..." \
--     -v cz_auditor_pass="..." -v cz_reconciler_pass="..." \
--     -f scripts/supabase/preprovision-roles.sql

SELECT set_config('cz.migrator_pass', :'cz_migrator_pass', false);
SELECT set_config('cz.runtime_pass', :'cz_runtime_pass', false);
SELECT set_config('cz.auditor_pass', :'cz_auditor_pass', false);
SELECT set_config('cz.reconciler_pass', :'cz_reconciler_pass', false);

DO $$
DECLARE
    v_migrator_pass   TEXT := current_setting('cz.migrator_pass');
    v_runtime_pass    TEXT := current_setting('cz.runtime_pass');
    v_auditor_pass    TEXT := current_setting('cz.auditor_pass');
    v_reconciler_pass TEXT := current_setting('cz.reconciler_pass');
    v_pass            TEXT;
    v_role            TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
        CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;

    FOR v_role, v_pass IN
        VALUES
            ('cz_fc_migrator',   v_migrator_pass),
            ('cz_fc_runtime',    v_runtime_pass),
            ('cz_fc_auditor',    v_auditor_pass),
            ('cz_fc_reconciler', v_reconciler_pass)
    LOOP
        IF v_pass IS NULL OR length(btrim(v_pass)) < 16 THEN
            RAISE EXCEPTION 'password for % must have at least 16 characters', v_role;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD %L',
                v_role, v_pass
            );
        ELSE
            EXECUTE format(
                'ALTER ROLE %I WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD %L',
                v_role, v_pass
            );
        END IF;
    END LOOP;

    ALTER ROLE cz_fc_migrator INHERIT;
    EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
    EXECUTE 'GRANT cz_fc_migrator TO ' || quote_ident(current_user);
    EXECUTE 'GRANT cz_fc_owner TO ' || quote_ident(current_user);

    EXECUTE format('GRANT USAGE, CREATE ON SCHEMA public TO %I, %I', 'cz_fc_migrator', 'cz_fc_owner');
    EXECUTE 'GRANT USAGE ON SCHEMA public TO cz_fc_runtime, cz_fc_auditor, cz_fc_reconciler';
    EXECUTE format('GRANT CREATE ON DATABASE %I TO %I', current_database(), 'cz_fc_migrator');

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
    END IF;
END
$$;
