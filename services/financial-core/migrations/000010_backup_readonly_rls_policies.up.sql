-- CORE_ZERO MISSION SECURITY-01 (AUDIT-A-HIGH-003): Policies SELECT auditáveis para cz_fc_backup e cz_fc_readonly sob FORCE RLS.
-- Preserva integralmente migrations 000001..000009, zero BYPASSRLS, zero USING (true) e zero privilégio para PUBLIC.

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_backup') THEN
        IF to_regclass('public.schema_migrations') IS NOT NULL THEN
            GRANT SELECT ON public.schema_migrations TO cz_fc_backup;
        END IF;

        -- Políticas SELECT estritas para pg_dump lógico não-privilegiado autenticado como cz_fc_backup (12 tabelas FORCE RLS).
        DROP POLICY IF EXISTS fc_accounts_select_backup ON public.accounts;
        CREATE POLICY fc_accounts_select_backup ON public.accounts FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_wallets_select_backup ON public.wallets;
        CREATE POLICY fc_wallets_select_backup ON public.wallets FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_tx_select_backup ON public.ledger_transactions;
        CREATE POLICY fc_tx_select_backup ON public.ledger_transactions FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_entries_select_backup ON public.ledger_entries;
        CREATE POLICY fc_entries_select_backup ON public.ledger_entries FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_resv_select_backup ON public.wallet_reservations;
        CREATE POLICY fc_resv_select_backup ON public.wallet_reservations FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_idem_select_backup ON public.idempotency_keys;
        CREATE POLICY fc_idem_select_backup ON public.idempotency_keys FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_outbox_select_backup ON public.outbox_events;
        CREATE POLICY fc_outbox_select_backup ON public.outbox_events FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_recon_select_backup ON public.reconciliation_runs;
        CREATE POLICY fc_recon_select_backup ON public.reconciliation_runs FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_audit_select_backup ON public.audit_events;
        CREATE POLICY fc_audit_select_backup ON public.audit_events FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_revoked_select_backup ON public.revoked_tokens;
        CREATE POLICY fc_revoked_select_backup ON public.revoked_tokens FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_pres_demo_select_backup ON presentation.demo_catalog_entries;
        CREATE POLICY fc_pres_demo_select_backup ON presentation.demo_catalog_entries FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');

        DROP POLICY IF EXISTS fc_pres_asset_select_backup ON presentation.asset_references;
        CREATE POLICY fc_pres_asset_select_backup ON presentation.asset_references FOR SELECT TO cz_fc_backup
            USING ((SELECT current_user) = 'cz_fc_backup');
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cz_fc_readonly') THEN
        -- Leitura auditável via contexto transacional explícito fc_sec.set_tx_context para as 7 tabelas concedidas em 000008.
        DROP POLICY IF EXISTS fc_accounts_select_readonly ON public.accounts;
        CREATE POLICY fc_accounts_select_readonly ON public.accounts FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_wallets_select_readonly ON public.wallets;
        CREATE POLICY fc_wallets_select_readonly ON public.wallets FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_tx_select_readonly ON public.ledger_transactions;
        CREATE POLICY fc_tx_select_readonly ON public.ledger_transactions FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_entries_select_readonly ON public.ledger_entries;
        CREATE POLICY fc_entries_select_readonly ON public.ledger_entries FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_resv_select_readonly ON public.wallet_reservations;
        CREATE POLICY fc_resv_select_readonly ON public.wallet_reservations FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_recon_select_readonly ON public.reconciliation_runs;
        CREATE POLICY fc_recon_select_readonly ON public.reconciliation_runs FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));

        DROP POLICY IF EXISTS fc_outbox_select_readonly ON public.outbox_events;
        CREATE POLICY fc_outbox_select_readonly ON public.outbox_events FOR SELECT TO cz_fc_readonly
            USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
    END IF;
END
$$;
