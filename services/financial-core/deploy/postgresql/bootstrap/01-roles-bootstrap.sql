-- CORE_ZERO 15A.3: Bootstrap parametrizado de roles com SCRAM-SHA-256 e privilegios minimos.
-- Nao armazena nem imprime senhas; exige parametros psql -v com >= 16 caracteres.
SET client_min_messages = warning;
SET password_encryption = 'scram-sha-256';

SELECT set_config('cz.migrator_pass', :'cz_migrator_pass', false);
SELECT set_config('cz.runtime_pass', :'cz_runtime_pass', false);
SELECT set_config('cz.auditor_pass', :'cz_auditor_pass', false);
SELECT set_config('cz.reconciler_pass', :'cz_reconciler_pass', false);
SELECT set_config('cz.readonly_pass', :'cz_readonly_pass', false);
SELECT set_config('cz.backup_pass', :'cz_backup_pass', false);
SELECT set_config('cz.monitor_pass', :'cz_monitor_pass', false);

DO $$
DECLARE
    v_db TEXT := current_database();
    v_role TEXT;
    v_pass TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
        CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;

    FOR v_role, v_pass IN
        VALUES
            ('cz_fc_migrator',   current_setting('cz.migrator_pass')),
            ('cz_fc_runtime',    current_setting('cz.runtime_pass')),
            ('cz_fc_auditor',    current_setting('cz.auditor_pass')),
            ('cz_fc_reconciler', current_setting('cz.reconciler_pass')),
            ('cz_fc_readonly',   current_setting('cz.readonly_pass')),
            ('cz_fc_backup',     current_setting('cz.backup_pass')),
            ('cz_fc_monitor',    current_setting('cz.monitor_pass'))
    LOOP
        IF v_pass IS NULL OR length(btrim(v_pass)) < 16 THEN
            RAISE EXCEPTION 'credencial para % deve possuir ao menos 16 caracteres', v_role;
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

        EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', v_db, v_role);
    END LOOP;

    ALTER ROLE cz_fc_migrator INHERIT;
    EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND NOT rolsuper) THEN
        EXECUTE format('GRANT cz_fc_owner TO %I', current_user);
        EXECUTE format('GRANT cz_fc_migrator TO %I', current_user);
    END IF;

    EXECUTE format('GRANT CREATE ON DATABASE %I TO cz_fc_migrator', v_db);
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_migrator WITH GRANT OPTION';
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner WITH GRANT OPTION';

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor') THEN
        EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
    END IF;
END
$$;
