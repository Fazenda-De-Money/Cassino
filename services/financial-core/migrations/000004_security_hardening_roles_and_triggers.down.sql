-- Reverte hardening da migration 000004 preservando roles de cluster compartilhadas e dados do ledger.

DROP TRIGGER IF EXISTS trg_wallets_identity_immutable ON public.wallets;
DROP FUNCTION IF EXISTS public.guard_wallet_identity();
DROP TABLE IF EXISTS public.revoked_tokens;
DROP SCHEMA IF EXISTS fc_sec CASCADE;

DO $$
DECLARE
    tbl TEXT;
    is_super BOOLEAN;
BEGIN
    SELECT rolsuper INTO is_super FROM pg_roles WHERE rolname = current_user;
    IF COALESCE(is_super, FALSE) AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
        FOREACH tbl IN ARRAY ARRAY[
            'accounts', 'wallets', 'ledger_transactions', 'ledger_entries',
            'wallet_reservations', 'idempotency_keys', 'outbox_events',
            'reconciliation_runs', 'audit_events', 'schema_migrations'
        ]
        LOOP
            EXECUTE format('ALTER TABLE public.%I OWNER TO postgres', tbl);
        END LOOP;
    END IF;
END
$$;
