-- CORE_ZERO Missão 12A: Endurecimento idempotente para ambiente PostgreSQL gerenciado (Supabase).
-- Revoga acessos de anon/authenticated (PostgREST) e de PUBLIC em schema_migrations.
-- Compatível tanto com Supabase gerenciado quanto com PostgreSQL local (:5436 / :5432).

DO $$
DECLARE
    r_name TEXT;
BEGIN
    FOREACH r_name IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r_name) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r_name);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r_name);
            EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r_name);
            IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'fc_sec') THEN
                EXECUTE format('REVOKE ALL ON SCHEMA fc_sec FROM %I', r_name);
                EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA fc_sec FROM %I', r_name);
            END IF;
        END IF;
    END LOOP;
END
$$;

DO $$
BEGIN
    IF to_regclass('public.schema_migrations') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON TABLE public.schema_migrations FROM PUBLIC';
    END IF;
END
$$;

DO $$
DECLARE
    r_name TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_owner')
       AND pg_has_role(current_user, 'cz_fc_owner', 'MEMBER') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC';

        FOREACH r_name IN ARRAY ARRAY['anon', 'authenticated']
        LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r_name) THEN
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r_name);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r_name);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE cz_fc_owner IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r_name);
            END IF;
        END LOOP;
    END IF;
END
$$;
