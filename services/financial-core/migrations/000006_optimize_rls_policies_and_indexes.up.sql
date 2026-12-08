-- CORE_ZERO Missão 07A (Experimental): Índice em destination_wallet_id e expressões RLS diretas inlineáveis em PG17.
-- Preserva 100% das 40 policies, FORCE RLS nas 10 tabelas, negação fail-closed sem contexto e zero BYPASSRLS.

CREATE INDEX IF NOT EXISTS idx_wallet_reservations_dest
    ON public.wallet_reservations (destination_wallet_id);

-- 1. wallets
ALTER POLICY fc_wallets_select_runtime ON public.wallets
    USING (
        (SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR (
            (SELECT pg_catalog.current_setting('app.actor_role', true)) = 'player'
            AND owner_id = (SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))
        )
    );
ALTER POLICY fc_wallets_select_ro ON public.wallets
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_wallets_insert_svc ON public.wallets
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_wallets_update_svc ON public.wallets
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));

-- 2. accounts
ALTER POLICY fc_accounts_select_runtime ON public.accounts
    USING (
        (SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR (
            (SELECT pg_catalog.current_setting('app.actor_role', true)) = 'player'
            AND EXISTS (
                SELECT 1 FROM public.wallets w
                WHERE w.account_id = accounts.id
                  AND w.owner_id = (SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))
            )
        )
    );
ALTER POLICY fc_accounts_select_ro ON public.accounts
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_accounts_insert_svc ON public.accounts
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
ALTER POLICY fc_accounts_update_svc ON public.accounts
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));

-- 3. ledger_entries
ALTER POLICY fc_entries_select_runtime ON public.ledger_entries
    USING (
        (SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR (
            (SELECT pg_catalog.current_setting('app.actor_role', true)) = 'player'
            AND EXISTS (
                SELECT 1 FROM public.wallets w
                WHERE w.id = ledger_entries.wallet_id
                  AND w.owner_id = (SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))
            )
        )
    );
ALTER POLICY fc_entries_select_ro ON public.ledger_entries
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_entries_insert_svc ON public.ledger_entries
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));

-- 4. ledger_transactions
ALTER POLICY fc_tx_select_runtime ON public.ledger_transactions
    USING (
        (SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR (
            (SELECT pg_catalog.current_setting('app.actor_role', true)) = 'player'
            AND EXISTS (
                SELECT 1 FROM public.ledger_entries le
                JOIN public.wallets w ON w.id = le.wallet_id
                WHERE le.transaction_id = ledger_transactions.id
                  AND w.owner_id = (SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))
            )
        )
    );
ALTER POLICY fc_tx_select_ro ON public.ledger_transactions
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_tx_insert_svc ON public.ledger_transactions
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));

-- 5. wallet_reservations
ALTER POLICY fc_resv_select_runtime ON public.wallet_reservations
    USING (
        (SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR (
            (SELECT pg_catalog.current_setting('app.actor_role', true)) = 'player'
            AND EXISTS (
                SELECT 1 FROM public.wallets w
                WHERE w.id IN (wallet_reservations.source_wallet_id, wallet_reservations.destination_wallet_id)
                  AND w.owner_id = (SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), ''))
            )
        )
    );
ALTER POLICY fc_resv_select_reconciler ON public.wallet_reservations
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_resv_insert_svc ON public.wallet_reservations
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));
ALTER POLICY fc_resv_update_svc ON public.wallet_reservations
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'system'));

-- 6. idempotency_keys
ALTER POLICY fc_idem_select_svc ON public.idempotency_keys
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_insert_svc ON public.idempotency_keys
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_update_svc ON public.idempotency_keys
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_delete_svc ON public.idempotency_keys
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));

-- 7. outbox_events
ALTER POLICY fc_outbox_select_runtime ON public.outbox_events
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system'));
ALTER POLICY fc_outbox_select_auditor ON public.outbox_events
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'service', 'admin', 'system'));
ALTER POLICY fc_outbox_insert_svc ON public.outbox_events
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
ALTER POLICY fc_outbox_update_svc ON public.outbox_events
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_outbox_insert_reconciler ON public.outbox_events
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) = 'reconciler');

-- 8. audit_events
ALTER POLICY fc_audit_select_runtime ON public.audit_events
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'auditor', 'service', 'system'));
ALTER POLICY fc_audit_select_auditor ON public.audit_events
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'admin', 'service', 'system'));
ALTER POLICY fc_audit_insert_svc ON public.audit_events
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
ALTER POLICY fc_audit_insert_reconciler ON public.audit_events
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) = 'reconciler');

-- 9. reconciliation_runs
ALTER POLICY fc_recon_select_runtime ON public.reconciliation_runs
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'auditor', 'reconciler', 'service', 'system'));
ALTER POLICY fc_recon_select_ro ON public.reconciliation_runs
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'reconciler', 'admin', 'service', 'system'));
ALTER POLICY fc_recon_insert_runtime ON public.reconciliation_runs
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'reconciler', 'service', 'system'));
ALTER POLICY fc_recon_insert_reconciler ON public.reconciliation_runs
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) = 'reconciler');

-- 10. revoked_tokens
ALTER POLICY fc_revoked_select_runtime ON public.revoked_tokens
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('service', 'admin', 'auditor', 'system'));
ALTER POLICY fc_revoked_select_auditor ON public.revoked_tokens
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('auditor', 'admin', 'service', 'system'));
ALTER POLICY fc_revoked_insert_svc ON public.revoked_tokens
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'service', 'system'));
ALTER POLICY fc_revoked_update_svc ON public.revoked_tokens
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'service', 'system'))
    WITH CHECK ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'service', 'system'));
ALTER POLICY fc_revoked_delete_svc ON public.revoked_tokens
    USING ((SELECT pg_catalog.current_setting('app.actor_role', true)) IN ('admin', 'service', 'system'));
