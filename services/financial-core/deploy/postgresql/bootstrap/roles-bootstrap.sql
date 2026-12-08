-- CORE_ZERO 15A.3: DDL estrutural das 8 roles PostgreSQL (SEM senhas e SEM hashes SCRAM).
-- Uso no CAIS/recuperacao: cria roles e memberships; atribua senhas novas via ALTER ROLE ou 01-roles-bootstrap.sql.
DO $$
DECLARE
    v_db TEXT := current_database();
    v_role TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner') THEN
        CREATE ROLE cz_fc_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;

    FOREACH v_role IN ARRAY ARRAY[
        'cz_fc_migrator',
        'cz_fc_runtime',
        'cz_fc_auditor',
        'cz_fc_reconciler',
        'cz_fc_readonly',
        'cz_fc_backup',
        'cz_fc_monitor'
    ]
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT',
                v_role
            );
        END IF;
        EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', v_db, v_role);
    END LOOP;

    ALTER ROLE cz_fc_migrator INHERIT;
    EXECUTE 'GRANT cz_fc_owner TO cz_fc_migrator WITH INHERIT TRUE, SET TRUE';
    EXECUTE format('GRANT CREATE ON DATABASE %I TO cz_fc_migrator', v_db);
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_migrator WITH GRANT OPTION';
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO cz_fc_owner WITH GRANT OPTION';

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_monitor') THEN
        EXECUTE 'GRANT pg_monitor TO cz_fc_monitor';
    END IF;
END
$$;
