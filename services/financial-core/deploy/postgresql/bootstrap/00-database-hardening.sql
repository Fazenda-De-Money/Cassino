-- CORE_ZERO 15A.3: Endurecimento inicial do banco alvo (idempotente, sem drop destrutivo).
DO $$
DECLARE
    v_db TEXT := current_database();
    v_ext_role TEXT;
BEGIN
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', v_db);
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;

    FOREACH v_ext_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_ext_role) THEN
            EXECUTE format('REVOKE CREATE ON SCHEMA public FROM %I', v_ext_role);
            EXECUTE format('REVOKE ALL ON SCHEMA public FROM %I', v_ext_role);
        END IF;
    END LOOP;
END
$$;

CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
