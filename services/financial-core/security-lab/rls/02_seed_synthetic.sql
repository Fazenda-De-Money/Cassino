-- CORE_ZERO Missão 05B: Seeds exclusivamente sintéticos para o laboratório PG17

INSERT INTO sec_lab.player_profiles (id, owner_id, email, display_name, account_role, status) VALUES
    ('11111111-1111-4111-8111-111111111111', 'player_a', 'player.a@exemplo.test', 'Jogador A Sintetico', 'PLAYER', 'ACTIVE'),
    ('22222222-2222-4222-8222-222222222222', 'player_b', 'player.b@exemplo.test', 'Jogador B Sintetico', 'PLAYER', 'ACTIVE'),
    ('33333333-3333-4333-8333-333333333333', 'support_01', 'support.01@admin.test', 'Suporte Lab', 'SUPPORT', 'ACTIVE'),
    ('44444444-4444-4444-8444-444444444444', 'operator_01', 'operator.01@admin.test', 'Operador Lab', 'OPERATOR', 'ACTIVE'),
    ('55555555-5555-4555-8555-555555555555', 'auditor_01', 'auditor.01@admin.test', 'Auditor Lab', 'AUDITOR', 'ACTIVE'),
    ('66666666-6666-4666-8666-666666666666', 'access_admin_01', 'access.admin@admin.test', 'Admin Acessos Lab', 'ACCESS_ADMIN', 'ACTIVE');

INSERT INTO sec_lab.player_preferences (id, owner_id, theme, sound_enabled, reduced_motion, text_scale) VALUES
    ('a1111111-1111-4111-8111-111111111111', 'player_a', 'emerald-dark', FALSE, TRUE, 'md'),
    ('b2222222-2222-4222-8222-222222222222', 'player_b', 'emerald-light', FALSE, FALSE, 'lg');

INSERT INTO sec_lab.player_history (owner_id, model_id, stake_minor, payout_minor, outcome, correlation_id) VALUES
    ('player_a', 'coinflip', 1000, 1960, 'WIN', 'corr-a-001'),
    ('player_a', 'dice', 500, 0, 'LOSS', 'corr-a-002'),
    ('player_b', 'roulette_eu', 2000, 4000, 'WIN', 'corr-b-001');

INSERT INTO sec_lab.test_sessions (id, owner_id, audience, host_origin, token_jti, mfa_verified, expires_at) VALUES
    ('71111111-1111-4111-8111-111111111111', 'player_a', 'core-zero-player-bff', 'player.localhost', 'jti-player-a-1', FALSE, now() + interval '2 hours'),
    ('72222222-2222-4222-8222-222222222222', 'player_b', 'core-zero-player-bff', 'player.localhost', 'jti-player-b-1', FALSE, now() + interval '2 hours'),
    ('73333333-3333-4333-8333-333333333333', 'support_01', 'core-zero-admin-api', 'admin.localhost', 'jti-support-1', TRUE, now() + interval '2 hours'),
    ('74444444-4444-4444-8444-444444444444', 'access_admin_01', 'core-zero-admin-api', 'admin.localhost', 'jti-admin-1', TRUE, now() + interval '2 hours');

INSERT INTO sec_lab.admin_records (id, record_type, target_owner_id, created_by, created_by_role, justification, payload) VALUES
    ('81111111-1111-4111-8111-111111111111', 'SUPPORT_NOTE', 'player_a', 'support_01', 'SUPPORT', 'Verificacao sintetica inicial de conta A', '{"ticket":"LAB-001"}'),
    ('82222222-2222-4222-8222-222222222222', 'CATALOG_GOVERNANCE', NULL, 'operator_01', 'OPERATOR', 'Conferencia somente leitura dos 4 modelos congelados', '{"catalog":"v1"}');

INSERT INTO sec_lab.lab_wallets (id, owner_id, owner_type, currency, available_balance, reserved_balance, status) VALUES
    ('90000000-0000-4000-8000-000000000001', 'system:house', 'SYSTEM', 'FCRED', 900000, 0, 'ACTIVE'),
    ('91111111-1111-4111-8111-111111111111', 'player_a', 'PLAYER', 'FCRED', 50000, 1000, 'ACTIVE'),
    ('92222222-2222-4222-8222-222222222222', 'player_b', 'PLAYER', 'FCRED', 75000, 0, 'ACTIVE');

INSERT INTO sec_lab.lab_ledger_entries (tx_id, wallet_id, owner_id, direction, amount, currency, balance_after) VALUES
    ('a0000001-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'system:house', 'DEBIT', 51000, 'FCRED', 900000),
    ('a0000001-0000-4000-8000-000000000001', '91111111-1111-4111-8111-111111111111', 'player_a', 'CREDIT', 51000, 'FCRED', 51000),
    ('a0000002-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001', 'system:house', 'DEBIT', 75000, 'FCRED', 825000),
    ('a0000002-0000-4000-8000-000000000002', '92222222-2222-4222-8222-222222222222', 'player_b', 'CREDIT', 75000, 'FCRED', 75000);

INSERT INTO sec_lab.lab_audit_events (actor_id, actor_role, action, resource_type, resource_id, outcome, correlation_id) VALUES
    ('system:bootstrap', 'INTERNAL_SERVICE', 'SEED_SYNTHETIC_DATA', 'sec_lab', 'corezero_sec_lab', 'SUCCESS', 'corr-seed-001');
