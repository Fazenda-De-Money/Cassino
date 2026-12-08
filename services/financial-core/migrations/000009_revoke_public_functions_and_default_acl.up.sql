-- CORE_ZERO Missão 15A.1: Revoga EXECUTE implícito de PUBLIC nas funções próprias e
-- aplica ALTER DEFAULT PRIVILEGES global para FUNCTIONS, TABLES e SEQUENCES.
-- Não altera funções de extensões (ex.: pg_stat_statements) nem objetos existentes de domínio.

DO $$
DECLARE
    fn_sig TEXT;
    fn_list TEXT[] := ARRAY[
        'public.forbid_mutation()',
        'public.enforce_same_xact_entry()',
        'public.verify_ledger_transaction_balanced()',
        'public.guard_wallet_identity()',
        'fc_sec.current_actor_role()',
        'fc_sec.current_actor_id()',
        'fc_sec.set_tx_context(text, text)'
    ];
    v_role TEXT;
BEGIN
    FOREACH fn_sig IN ARRAY fn_list
    LOOP
        IF to_regprocedure(fn_sig) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn_sig);
        END IF;
    END LOOP;

    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'presentation') THEN
        EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA presentation FROM PUBLIC';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'fc_sec') THEN
        FOREACH v_role IN ARRAY ARRAY['cz_fc_runtime', 'cz_fc_auditor', 'cz_fc_reconciler', 'cz_fc_readonly']
        LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
                IF to_regprocedure('fc_sec.current_actor_role()') IS NOT NULL THEN
                    EXECUTE format('GRANT EXECUTE ON FUNCTION fc_sec.current_actor_role() TO %I', v_role);
                END IF;
                IF to_regprocedure('fc_sec.current_actor_id()') IS NOT NULL THEN
                    EXECUTE format('GRANT EXECUTE ON FUNCTION fc_sec.current_actor_id() TO %I', v_role);
                END IF;
                IF to_regprocedure('fc_sec.set_tx_context(text, text)') IS NOT NULL THEN
                    EXECUTE format('GRANT EXECUTE ON FUNCTION fc_sec.set_tx_context(text, text) TO %I', v_role);
                END IF;
            END IF;
        END LOOP;
    END IF;

    -- Escopo global (sem IN SCHEMA) garante registro real em pg_default_acl para FUNCTIONS
    FOREACH v_role IN ARRAY ARRAY['cz_fc_owner', 'cz_fc_migrator']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role)
           AND (
               EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper)
               OR pg_has_role(current_user, v_role, 'MEMBER')
           ) THEN
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC', v_role);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON TABLES FROM PUBLIC', v_role);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON SEQUENCES FROM PUBLIC', v_role);
        END IF;
    END LOOP;
END
$$;
