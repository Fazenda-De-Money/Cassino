-- Reverte otimizações da migration 000006 restaurando as expressões literais da migration 000005.

DROP INDEX IF EXISTS public.idx_wallet_reservations_dest;

ALTER POLICY fc_wallets_select_runtime ON public.wallets
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL AND owner_id = (SELECT fc_sec.current_actor_id()))
    ));
ALTER POLICY fc_wallets_select_ro ON public.wallets
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_wallets_insert_svc ON public.wallets
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_wallets_update_svc ON public.wallets
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

ALTER POLICY fc_accounts_select_runtime ON public.accounts
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.account_id = accounts.id AND w.owner_id = (SELECT fc_sec.current_actor_id())))
    ));
ALTER POLICY fc_accounts_select_ro ON public.accounts
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_accounts_insert_svc ON public.accounts
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));
ALTER POLICY fc_accounts_update_svc ON public.accounts
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));

ALTER POLICY fc_entries_select_runtime ON public.ledger_entries
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.id = ledger_entries.wallet_id AND w.owner_id = (SELECT fc_sec.current_actor_id())))
    ));
ALTER POLICY fc_entries_select_ro ON public.ledger_entries
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_entries_insert_svc ON public.ledger_entries
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

ALTER POLICY fc_tx_select_runtime ON public.ledger_transactions
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (
                SELECT 1 FROM public.ledger_entries le
                JOIN public.wallets w ON w.id = le.wallet_id
                WHERE le.transaction_id = ledger_transactions.id AND w.owner_id = (SELECT fc_sec.current_actor_id())
            ))
    ));
ALTER POLICY fc_tx_select_ro ON public.ledger_transactions
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_tx_insert_svc ON public.ledger_transactions
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

ALTER POLICY fc_resv_select_runtime ON public.wallet_reservations
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (
                SELECT 1 FROM public.wallets w
                WHERE w.id IN (wallet_reservations.source_wallet_id, wallet_reservations.destination_wallet_id)
                  AND w.owner_id = (SELECT fc_sec.current_actor_id())
            ))
    ));
ALTER POLICY fc_resv_select_reconciler ON public.wallet_reservations
    USING ((SELECT fc_sec.current_actor_role()) IN ('reconciler', 'service', 'admin', 'system'));
ALTER POLICY fc_resv_insert_svc ON public.wallet_reservations
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));
ALTER POLICY fc_resv_update_svc ON public.wallet_reservations
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));

ALTER POLICY fc_idem_select_svc ON public.idempotency_keys
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_insert_svc ON public.idempotency_keys
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_update_svc ON public.idempotency_keys
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_idem_delete_svc ON public.idempotency_keys
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

ALTER POLICY fc_outbox_select_runtime ON public.outbox_events
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system'));
ALTER POLICY fc_outbox_select_auditor ON public.outbox_events
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'service', 'admin', 'system'));
ALTER POLICY fc_outbox_insert_svc ON public.outbox_events
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
ALTER POLICY fc_outbox_update_svc ON public.outbox_events
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
ALTER POLICY fc_outbox_insert_reconciler ON public.outbox_events
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

ALTER POLICY fc_audit_select_runtime ON public.audit_events
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'auditor', 'service', 'system'));
ALTER POLICY fc_audit_select_auditor ON public.audit_events
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'admin', 'service', 'system'));
ALTER POLICY fc_audit_insert_svc ON public.audit_events
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
ALTER POLICY fc_audit_insert_reconciler ON public.audit_events
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

ALTER POLICY fc_recon_select_runtime ON public.reconciliation_runs
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'auditor', 'reconciler', 'service', 'system'));
ALTER POLICY fc_recon_select_ro ON public.reconciliation_runs
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'admin', 'service', 'system'));
ALTER POLICY fc_recon_insert_runtime ON public.reconciliation_runs
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'reconciler', 'service', 'system'));
ALTER POLICY fc_recon_insert_reconciler ON public.reconciliation_runs
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

ALTER POLICY fc_revoked_select_runtime ON public.revoked_tokens
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'auditor', 'system'));
ALTER POLICY fc_revoked_select_auditor ON public.revoked_tokens
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'admin', 'service', 'system'));
ALTER POLICY fc_revoked_insert_svc ON public.revoked_tokens
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
ALTER POLICY fc_revoked_update_svc ON public.revoked_tokens
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
ALTER POLICY fc_revoked_delete_svc ON public.revoked_tokens
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
