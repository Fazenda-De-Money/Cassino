-- CORE_ZERO Missão 06A (Experimental): ENABLE + FORCE ROW LEVEL SECURITY e policies granulares nas 10 tabelas.
-- Requer migration 000004 (fc_sec e roles cz_fc_*). NÃO aplicar no :5432 estável.

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbox_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliation_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens FORCE ROW LEVEL SECURITY;

-- 1. wallets
CREATE POLICY fc_wallets_select_runtime ON public.wallets FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL AND owner_id = (SELECT fc_sec.current_actor_id()))
    ));
CREATE POLICY fc_wallets_select_ro ON public.wallets FOR SELECT TO cz_fc_auditor, cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
CREATE POLICY fc_wallets_insert_svc ON public.wallets FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
CREATE POLICY fc_wallets_update_svc ON public.wallets FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

-- 2. accounts
CREATE POLICY fc_accounts_select_runtime ON public.accounts FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.account_id = accounts.id AND w.owner_id = (SELECT fc_sec.current_actor_id())))
    ));
CREATE POLICY fc_accounts_select_ro ON public.accounts FOR SELECT TO cz_fc_auditor, cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
CREATE POLICY fc_accounts_insert_svc ON public.accounts FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));
CREATE POLICY fc_accounts_update_svc ON public.accounts FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));

-- 3. ledger_entries (append-only; player vê apenas entradas das próprias carteiras)
CREATE POLICY fc_entries_select_runtime ON public.ledger_entries FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.id = ledger_entries.wallet_id AND w.owner_id = (SELECT fc_sec.current_actor_id())))
    ));
CREATE POLICY fc_entries_select_ro ON public.ledger_entries FOR SELECT TO cz_fc_auditor, cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
CREATE POLICY fc_entries_insert_svc ON public.ledger_entries FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

-- 4. ledger_transactions (append-only)
CREATE POLICY fc_tx_select_runtime ON public.ledger_transactions FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (
                SELECT 1 FROM public.ledger_entries le
                JOIN public.wallets w ON w.id = le.wallet_id
                WHERE le.transaction_id = ledger_transactions.id AND w.owner_id = (SELECT fc_sec.current_actor_id())
            ))
    ));
CREATE POLICY fc_tx_select_ro ON public.ledger_transactions FOR SELECT TO cz_fc_auditor, cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'service', 'admin', 'system'));
CREATE POLICY fc_tx_insert_svc ON public.ledger_transactions FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

-- 5. wallet_reservations
CREATE POLICY fc_resv_select_runtime ON public.wallet_reservations FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IS NOT NULL AND (
        (SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system')
        OR ((SELECT fc_sec.current_actor_role()) = 'player' AND (SELECT fc_sec.current_actor_id()) IS NOT NULL
            AND EXISTS (
                SELECT 1 FROM public.wallets w
                WHERE w.id IN (wallet_reservations.source_wallet_id, wallet_reservations.destination_wallet_id)
                  AND w.owner_id = (SELECT fc_sec.current_actor_id())
            ))
    ));
CREATE POLICY fc_resv_select_reconciler ON public.wallet_reservations FOR SELECT TO cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('reconciler', 'service', 'admin', 'system'));
CREATE POLICY fc_resv_insert_svc ON public.wallet_reservations FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));
CREATE POLICY fc_resv_update_svc ON public.wallet_reservations FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'system'));

-- 6. idempotency_keys (exclusiva de serviço)
CREATE POLICY fc_idem_select_svc ON public.idempotency_keys FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
CREATE POLICY fc_idem_insert_svc ON public.idempotency_keys FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
CREATE POLICY fc_idem_update_svc ON public.idempotency_keys FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
CREATE POLICY fc_idem_delete_svc ON public.idempotency_keys FOR DELETE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));

-- 7. outbox_events
CREATE POLICY fc_outbox_select_runtime ON public.outbox_events FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'auditor', 'reconciler', 'system'));
CREATE POLICY fc_outbox_select_auditor ON public.outbox_events FOR SELECT TO cz_fc_auditor
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'service', 'admin', 'system'));
CREATE POLICY fc_outbox_insert_svc ON public.outbox_events FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
CREATE POLICY fc_outbox_update_svc ON public.outbox_events FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'system'));
CREATE POLICY fc_outbox_insert_reconciler ON public.outbox_events FOR INSERT TO cz_fc_reconciler
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

-- 8. audit_events (append-only; bloqueado para players)
CREATE POLICY fc_audit_select_runtime ON public.audit_events FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'auditor', 'service', 'system'));
CREATE POLICY fc_audit_select_auditor ON public.audit_events FOR SELECT TO cz_fc_auditor
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'admin', 'service', 'system'));
CREATE POLICY fc_audit_insert_svc ON public.audit_events FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('service', 'payout_service', 'admin', 'reconciler', 'system'));
CREATE POLICY fc_audit_insert_reconciler ON public.audit_events FOR INSERT TO cz_fc_reconciler
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

-- 9. reconciliation_runs
CREATE POLICY fc_recon_select_runtime ON public.reconciliation_runs FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'auditor', 'reconciler', 'service', 'system'));
CREATE POLICY fc_recon_select_ro ON public.reconciliation_runs FOR SELECT TO cz_fc_auditor, cz_fc_reconciler
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'reconciler', 'admin', 'service', 'system'));
CREATE POLICY fc_recon_insert_runtime ON public.reconciliation_runs FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'reconciler', 'service', 'system'));
CREATE POLICY fc_recon_insert_reconciler ON public.reconciliation_runs FOR INSERT TO cz_fc_reconciler
    WITH CHECK ((SELECT fc_sec.current_actor_role()) = 'reconciler');

-- 10. revoked_tokens
CREATE POLICY fc_revoked_select_runtime ON public.revoked_tokens FOR SELECT TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('service', 'admin', 'auditor', 'system'));
CREATE POLICY fc_revoked_select_auditor ON public.revoked_tokens FOR SELECT TO cz_fc_auditor
    USING ((SELECT fc_sec.current_actor_role()) IN ('auditor', 'admin', 'service', 'system'));
CREATE POLICY fc_revoked_insert_svc ON public.revoked_tokens FOR INSERT TO cz_fc_runtime
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
CREATE POLICY fc_revoked_update_svc ON public.revoked_tokens FOR UPDATE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'))
    WITH CHECK ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
CREATE POLICY fc_revoked_delete_svc ON public.revoked_tokens FOR DELETE TO cz_fc_runtime
    USING ((SELECT fc_sec.current_actor_role()) IN ('admin', 'service', 'system'));
