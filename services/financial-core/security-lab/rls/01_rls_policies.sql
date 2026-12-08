-- CORE_ZERO Missão 05B: Contexto Transacional, Triggers de Integridade e FORCE RLS

SET ROLE cz_owner;

CREATE OR REPLACE FUNCTION sec_app.current_actor_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), '');
$$;

CREATE OR REPLACE FUNCTION sec_app.current_actor_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT CASE pg_catalog.current_setting('app.actor_role', true)
        WHEN 'PLAYER' THEN 'PLAYER'
        WHEN 'SUPPORT' THEN 'SUPPORT'
        WHEN 'OPERATOR' THEN 'OPERATOR'
        WHEN 'AUDITOR' THEN 'AUDITOR'
        WHEN 'ACCESS_ADMIN' THEN 'ACCESS_ADMIN'
        WHEN 'INTERNAL_SERVICE' THEN 'INTERNAL_SERVICE'
        ELSE NULL
    END;
$$;

CREATE OR REPLACE FUNCTION sec_app.current_session_aud()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT NULLIF(pg_catalog.current_setting('app.session_aud', true), '');
$$;

CREATE OR REPLACE FUNCTION sec_app.current_mfa_verified()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT pg_catalog.current_setting('app.mfa_verified', true) = 'true';
$$;

CREATE OR REPLACE FUNCTION sec_app.is_admin_context(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT sec_app.current_actor_id() IS NOT NULL
       AND sec_app.current_actor_role() = ANY(allowed_roles)
       AND sec_app.current_session_aud() = 'core-zero-admin-api'
       AND sec_app.current_mfa_verified();
$$;

CREATE OR REPLACE FUNCTION sec_app.set_tx_context(
    p_actor_id TEXT,
    p_actor_role TEXT,
    p_session_aud TEXT,
    p_mfa_verified BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF p_actor_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_id)) = 0 OR pg_catalog.length(p_actor_id) > 64 THEN
        RAISE EXCEPTION 'invalid actor_id in tx context' USING ERRCODE = '22023';
    END IF;
    IF p_actor_role NOT IN ('PLAYER', 'SUPPORT', 'OPERATOR', 'AUDITOR', 'ACCESS_ADMIN', 'INTERNAL_SERVICE') THEN
        RAISE EXCEPTION 'invalid actor_role in tx context' USING ERRCODE = '22023';
    END IF;
    IF p_session_aud NOT IN ('core-zero-player-bff', 'core-zero-admin-api', 'core-zero-financial-core') THEN
        RAISE EXCEPTION 'invalid session_aud in tx context' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_catalog.set_config('app.actor_id', p_actor_id, true);
    PERFORM pg_catalog.set_config('app.actor_role', p_actor_role, true);
    PERFORM pg_catalog.set_config('app.session_aud', p_session_aud, true);
    PERFORM pg_catalog.set_config('app.mfa_verified', CASE WHEN p_mfa_verified THEN 'true' ELSE 'false' END, true);
END;
$$;

-- SECURITY DEFINER controlada (dona cz_owner): altera account_role somente por ACCESS_ADMIN
-- em contexto admin+MFA sobre terceiros, registrando trilha atômica em lab_audit_events.
CREATE OR REPLACE FUNCTION sec_app.admin_set_account_role(
    p_target_owner_id TEXT,
    p_new_role TEXT,
    p_justification TEXT,
    p_correlation_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_id TEXT := sec_app.current_actor_id();
    v_actor_role TEXT := sec_app.current_actor_role();
BEGIN
    IF NOT sec_app.is_admin_context(ARRAY['ACCESS_ADMIN']) THEN
        RAISE EXCEPTION 'ACCESS_ADMIN with MFA admin session required' USING ERRCODE = '42501';
    END IF;
    IF p_target_owner_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_target_owner_id)) = 0 THEN
        RAISE EXCEPTION 'target_owner_id required' USING ERRCODE = '22023';
    END IF;
    IF p_target_owner_id = v_actor_id THEN
        RAISE EXCEPTION 'self role elevation forbidden' USING ERRCODE = '42501';
    END IF;
    IF p_new_role NOT IN ('PLAYER', 'SUPPORT', 'OPERATOR', 'AUDITOR', 'ACCESS_ADMIN') THEN
        RAISE EXCEPTION 'invalid target role %', p_new_role USING ERRCODE = '22023';
    END IF;
    IF p_justification IS NULL OR pg_catalog.length(pg_catalog.btrim(p_justification)) < 8 THEN
        RAISE EXCEPTION 'justification must be at least 8 characters' USING ERRCODE = '22023';
    END IF;

    UPDATE sec_lab.player_profiles
    SET account_role = p_new_role, updated_at = pg_catalog.now()
    WHERE owner_id = p_target_owner_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'target profile % not found', p_target_owner_id USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO sec_lab.lab_audit_events (
        actor_id, actor_role, action, resource_type, resource_id, outcome, correlation_id
    ) VALUES (
        v_actor_id, v_actor_role, 'ACCOUNT_ROLE_UPDATED', 'player_profile',
        p_target_owner_id, 'SUCCESS', COALESCE(NULLIF(p_correlation_id, ''), 'corr-admin-role')
    );
END;
$$;

CREATE OR REPLACE FUNCTION sec_lab.forbid_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'immutable security-lab table % cannot be modified via %', TG_TABLE_NAME, TG_OP
        USING ERRCODE = '55000';
END;
$$;

CREATE OR REPLACE FUNCTION sec_lab.guard_immutable_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
        RAISE EXCEPTION 'owner_id is immutable on %', TG_TABLE_NAME USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_lab_ledger_immutable BEFORE UPDATE OR DELETE ON sec_lab.lab_ledger_entries
    FOR EACH ROW EXECUTE FUNCTION sec_lab.forbid_immutable_mutation();
CREATE TRIGGER trg_lab_audit_immutable BEFORE UPDATE OR DELETE ON sec_lab.lab_audit_events
    FOR EACH ROW EXECUTE FUNCTION sec_lab.forbid_immutable_mutation();
CREATE TRIGGER trg_lab_history_immutable BEFORE UPDATE OR DELETE ON sec_lab.player_history
    FOR EACH ROW EXECUTE FUNCTION sec_lab.forbid_immutable_mutation();
CREATE TRIGGER trg_profiles_owner_immutable BEFORE UPDATE ON sec_lab.player_profiles
    FOR EACH ROW EXECUTE FUNCTION sec_lab.guard_immutable_owner();
CREATE TRIGGER trg_prefs_owner_immutable BEFORE UPDATE ON sec_lab.player_preferences
    FOR EACH ROW EXECUTE FUNCTION sec_lab.guard_immutable_owner();

ALTER TABLE sec_lab.player_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.player_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.player_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.player_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.player_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.player_history FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.test_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.admin_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.admin_records FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_wallets FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_ledger_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sec_lab.lab_audit_events FORCE ROW LEVEL SECURITY;

-- Policies granulares: player_profiles
CREATE POLICY profiles_select_runtime ON sec_lab.player_profiles FOR SELECT TO cz_app_runtime
    USING ((SELECT sec_app.current_actor_id()) IS NOT NULL AND (
        ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','AUDITOR','ACCESS_ADMIN']))
    ));
CREATE POLICY profiles_select_owner_scoped ON sec_lab.player_profiles FOR SELECT TO cz_owner
    USING ((SELECT sec_app.is_admin_context(ARRAY['ACCESS_ADMIN'])));
CREATE POLICY profiles_select_support_auditor ON sec_lab.player_profiles FOR SELECT TO cz_support_ro, cz_auditor_ro
    USING ((SELECT sec_app.is_admin_context(ARRAY['SUPPORT','AUDITOR'])));
CREATE POLICY profiles_insert_player ON sec_lab.player_profiles FOR INSERT TO cz_app_runtime
    WITH CHECK ((SELECT sec_app.current_actor_id()) IS NOT NULL AND (SELECT sec_app.current_actor_role()) = 'PLAYER'
        AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()) AND account_role = 'PLAYER');
CREATE POLICY profiles_update_player ON sec_lab.player_profiles FOR UPDATE TO cz_app_runtime
    USING ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()) AND account_role = 'PLAYER');
CREATE POLICY profiles_update_role_definer ON sec_lab.player_profiles FOR UPDATE TO cz_owner
    USING ((SELECT sec_app.is_admin_context(ARRAY['ACCESS_ADMIN'])) AND owner_id <> (SELECT sec_app.current_actor_id()))
    WITH CHECK ((SELECT sec_app.is_admin_context(ARRAY['ACCESS_ADMIN'])) AND owner_id <> (SELECT sec_app.current_actor_id()));

-- Policies granulares: player_preferences
CREATE POLICY prefs_select_own ON sec_lab.player_preferences FOR SELECT TO cz_app_runtime
    USING ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()));
CREATE POLICY prefs_insert_own ON sec_lab.player_preferences FOR INSERT TO cz_app_runtime
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()));
CREATE POLICY prefs_update_own ON sec_lab.player_preferences FOR UPDATE TO cz_app_runtime
    USING ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()));

-- Policies granulares: player_history
CREATE POLICY history_select_runtime ON sec_lab.player_history FOR SELECT TO cz_app_runtime
    USING (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','AUDITOR'])));
CREATE POLICY history_service_select ON sec_lab.player_history FOR SELECT TO cz_ledger_writer
    USING ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');
CREATE POLICY history_service_insert ON sec_lab.player_history FOR INSERT TO cz_ledger_writer
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');

-- Policies granulares: test_sessions
CREATE POLICY sessions_select_runtime ON sec_lab.test_sessions FOR SELECT TO cz_app_runtime
    USING (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()) AND audience = 'core-zero-player-bff')
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','AUDITOR','ACCESS_ADMIN'])));
CREATE POLICY sessions_insert_player ON sec_lab.test_sessions FOR INSERT TO cz_app_runtime
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()) AND audience = 'core-zero-player-bff' AND host_origin = 'player.localhost' AND mfa_verified = FALSE);
CREATE POLICY sessions_update_revoke ON sec_lab.test_sessions FOR UPDATE TO cz_app_runtime
    USING (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()) AND audience = 'core-zero-player-bff')
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','ACCESS_ADMIN'])))
    WITH CHECK (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND owner_id = (SELECT sec_app.current_actor_id()) AND audience = 'core-zero-player-bff')
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','ACCESS_ADMIN'])));

-- Policies granulares: admin_records
CREATE POLICY sessions_select_support_auditor ON sec_lab.test_sessions FOR SELECT TO cz_support_ro, cz_auditor_ro
    USING ((SELECT sec_app.is_admin_context(ARRAY['SUPPORT','AUDITOR'])));
CREATE POLICY admin_records_select ON sec_lab.admin_records FOR SELECT TO cz_app_runtime
    USING ((SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','AUDITOR','ACCESS_ADMIN'])));
CREATE POLICY admin_records_select_auditor ON sec_lab.admin_records FOR SELECT TO cz_auditor_ro
    USING ((SELECT sec_app.is_admin_context(ARRAY['AUDITOR'])));
CREATE POLICY admin_records_insert ON sec_lab.admin_records FOR INSERT TO cz_app_runtime
    WITH CHECK ((SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','ACCESS_ADMIN'])) AND created_by = (SELECT sec_app.current_actor_id()) AND created_by_role = (SELECT sec_app.current_actor_role()));

-- Policies granulares: lab_wallets, lab_ledger_entries & lab_audit_events
CREATE POLICY wallets_select_runtime ON sec_lab.lab_wallets FOR SELECT TO cz_app_runtime
    USING (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
        OR (SELECT sec_app.is_admin_context(ARRAY['SUPPORT','OPERATOR','AUDITOR','ACCESS_ADMIN'])));
CREATE POLICY wallets_select_support_auditor ON sec_lab.lab_wallets FOR SELECT TO cz_support_ro, cz_auditor_ro
    USING ((SELECT sec_app.is_admin_context(ARRAY['SUPPORT','AUDITOR'])));
CREATE POLICY wallets_service_select ON sec_lab.lab_wallets FOR SELECT TO cz_ledger_writer
    USING ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');
CREATE POLICY wallets_service_insert ON sec_lab.lab_wallets FOR INSERT TO cz_ledger_writer
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');
CREATE POLICY wallets_service_update ON sec_lab.lab_wallets FOR UPDATE TO cz_ledger_writer
    USING ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core')
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');

CREATE POLICY ledger_select_runtime ON sec_lab.lab_ledger_entries FOR SELECT TO cz_app_runtime
    USING (((SELECT sec_app.current_actor_role()) = 'PLAYER' AND (SELECT sec_app.current_session_aud()) = 'core-zero-player-bff' AND owner_id = (SELECT sec_app.current_actor_id()))
        OR (SELECT sec_app.is_admin_context(ARRAY['OPERATOR','AUDITOR'])));
CREATE POLICY ledger_service_select ON sec_lab.lab_ledger_entries FOR SELECT TO cz_ledger_writer
    USING ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');
CREATE POLICY ledger_service_insert ON sec_lab.lab_ledger_entries FOR INSERT TO cz_ledger_writer
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');

CREATE POLICY audit_select_runtime ON sec_lab.lab_audit_events FOR SELECT TO cz_app_runtime
    USING ((SELECT sec_app.is_admin_context(ARRAY['AUDITOR','ACCESS_ADMIN'])));
CREATE POLICY audit_select_auditor ON sec_lab.lab_audit_events FOR SELECT TO cz_auditor_ro
    USING ((SELECT sec_app.is_admin_context(ARRAY['AUDITOR'])));
CREATE POLICY audit_insert_definer ON sec_lab.lab_audit_events FOR INSERT TO cz_owner
    WITH CHECK ((SELECT sec_app.is_admin_context(ARRAY['ACCESS_ADMIN'])));
CREATE POLICY audit_service_select ON sec_lab.lab_audit_events FOR SELECT TO cz_ledger_writer
    USING ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');
CREATE POLICY audit_service_insert ON sec_lab.lab_audit_events FOR INSERT TO cz_ledger_writer
    WITH CHECK ((SELECT sec_app.current_actor_role()) = 'INTERNAL_SERVICE' AND (SELECT sec_app.current_session_aud()) = 'core-zero-financial-core');

RESET ROLE;

REVOKE ALL ON FUNCTION sec_app.admin_set_account_role(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sec_app.admin_set_account_role(TEXT, TEXT, TEXT, TEXT) TO cz_app_runtime;
GRANT EXECUTE ON FUNCTION sec_app.set_tx_context(TEXT, TEXT, TEXT, BOOLEAN) TO cz_app_runtime, cz_ledger_writer, cz_auditor_ro, cz_support_ro, cz_lab_owner_probe;
GRANT EXECUTE ON FUNCTION sec_app.current_actor_id(), sec_app.current_actor_role(), sec_app.current_session_aud(), sec_app.current_mfa_verified(), sec_app.is_admin_context(TEXT[]) TO cz_app_runtime, cz_ledger_writer, cz_auditor_ro, cz_support_ro, cz_lab_owner_probe;
