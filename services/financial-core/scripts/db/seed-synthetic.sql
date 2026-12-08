-- Seed sintético idempotente da instância PostgreSQL 15A.1 (executado via cz_fc_runtime).
BEGIN;
SELECT fc_sec.set_tx_context('service', 'bootstrap-15a1');

INSERT INTO public.accounts (id, code, name, account_type, currency, allow_negative, status, metadata)
VALUES
  ('15a10000-0000-4000-8000-000000000000', 'SYS_HOUSE_FCRED', 'System House Treasury (Synthetic)', 'ASSET', 'FCRED', TRUE, 'ACTIVE', '{"synthetic":true,"source":"bootstrap-15a1"}'::jsonb),
  ('15a10000-0000-4000-8000-000000000001', 'SYNTH_PLAYER_01', 'Synthetic Player 01', 'LIABILITY', 'FCRED', FALSE, 'ACTIVE', '{"synthetic":true,"source":"bootstrap-15a1"}'::jsonb),
  ('15a10000-0000-4000-8000-000000000002', 'SYNTH_PLAYER_02', 'Synthetic Player 02', 'LIABILITY', 'FCRED', FALSE, 'ACTIVE', '{"synthetic":true,"source":"bootstrap-15a1"}'::jsonb)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.wallets (id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, version, status)
SELECT a.wallet_id, a.account_id, a.owner_id, a.owner_type, 'FCRED', 0, 0, 0, 'ACTIVE'
FROM (
  VALUES
    ('25a10000-0000-4000-8000-000000000000'::uuid, (SELECT id FROM public.accounts WHERE code = 'SYS_HOUSE_FCRED'), 'system:house', 'SYSTEM'),
    ('25a10000-0000-4000-8000-000000000001'::uuid, (SELECT id FROM public.accounts WHERE code = 'SYNTH_PLAYER_01'), 'synth-player-01', 'PLAYER'),
    ('25a10000-0000-4000-8000-000000000002'::uuid, (SELECT id FROM public.accounts WHERE code = 'SYNTH_PLAYER_02'), 'synth-player-02', 'PLAYER')
) AS a(wallet_id, account_id, owner_id, owner_type)
ON CONFLICT (owner_id, currency) DO NOTHING;

DO $$
DECLARE
  v_house_acc UUID;
  v_house_wal UUID;
  v_p1_acc UUID;
  v_p1_wal UUID;
  v_tx_id UUID := '35a10000-0000-4000-8000-000000000001';
  v_grant BIGINT := 10000;
  v_house_bal BIGINT;
  v_p1_bal BIGINT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = 'boot-15a1-grant-01'
  ) THEN
    SELECT id, account_id INTO v_house_wal, v_house_acc
    FROM public.wallets WHERE owner_id = 'system:house' AND currency = 'FCRED';

    SELECT id, account_id INTO v_p1_wal, v_p1_acc
    FROM public.wallets WHERE owner_id = 'synth-player-01' AND currency = 'FCRED';

    INSERT INTO public.idempotency_keys (operation, key, request_hash, status, response_status, response_body, resource_id)
    VALUES (
      'CREDIT_GRANT',
      'boot-15a1-grant-01',
      'a15a100000000000000000000000000000000000000000000000000000000001',
      'COMPLETED',
      201,
      '{"synthetic":true,"idempotency_key":"boot-15a1-grant-01"}'::jsonb,
      v_tx_id
    )
    ON CONFLICT (operation, key) DO NOTHING;

    INSERT INTO public.ledger_transactions (id, transaction_type, reference_id, idempotency_key, description, metadata)
    VALUES (
      v_tx_id,
      'CREDIT_GRANT',
      'boot-15a1-grant-01',
      'boot-15a1-grant-01',
      'Bootstrap 15A.1 synthetic credit grant',
      '{"synthetic":true,"source":"bootstrap-15a1"}'::jsonb
    );

    UPDATE public.wallets
    SET available_balance = available_balance - v_grant,
        version = version + 1,
        updated_at = pg_catalog.now()
    WHERE id = v_house_wal
    RETURNING available_balance INTO v_house_bal;

    UPDATE public.wallets
    SET available_balance = available_balance + v_grant,
        version = version + 1,
        updated_at = pg_catalog.now()
    WHERE id = v_p1_wal
    RETURNING available_balance INTO v_p1_bal;

    INSERT INTO public.ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after)
    VALUES
      ('45a10000-0000-4000-8000-000000000001', v_tx_id, v_house_acc, v_house_wal, 'DEBIT', v_grant, 'FCRED', v_house_bal),
      ('45a10000-0000-4000-8000-000000000002', v_tx_id, v_p1_acc, v_p1_wal, 'CREDIT', v_grant, 'FCRED', v_p1_bal);

    INSERT INTO public.audit_events (event_uid, actor_type, actor_id, action, entity_type, entity_id, idempotency_key, after_state, metadata)
    VALUES (
      '55a10000-0000-4000-8000-000000000001',
      'service',
      'bootstrap-15a1',
      'SYNTHETIC_CREDIT_GRANT',
      'ledger_transaction',
      v_tx_id::text,
      'boot-15a1-grant-01',
      jsonb_build_object('amount', v_grant, 'currency', 'FCRED', 'target_owner', 'synth-player-01'),
      '{"synthetic":true}'::jsonb
    );
  END IF;
END
$$;

INSERT INTO presentation.demo_catalog_entries (
  id, slug, name, category, description, version, availability, local_route,
  thumbnail_path, visual_config, asset_version, provenance, license_status, a11y_config, is_catalog_v1
)
VALUES
  (
    '65a10000-0000-4000-8000-000000000001',
    'synth-demo-01',
    'Synthetic Demo Entry 01',
    'arcade-sim',
    'Entrada experimental sintética 01 para validação de catálogo isolado.',
    '1.0.0',
    'EXPERIMENTAL',
    '/demo/synth-01',
    'assets/synth-01/thumb.png',
    '{"theme":"carbon","synthetic":true}'::jsonb,
    '1',
    'ORIGINAL',
    'INTERNAL_SYNTHETIC',
    '{"reduced_motion":true}'::jsonb,
    FALSE
  ),
  (
    '65a10000-0000-4000-8000-000000000002',
    'synth-demo-02',
    'Synthetic Demo Entry 02',
    'table-sim',
    'Entrada experimental sintética 02 para validação de catálogo isolado.',
    '1.0.0',
    'EXPERIMENTAL',
    '/demo/synth-02',
    'assets/synth-02/thumb.png',
    '{"theme":"slate","synthetic":true}'::jsonb,
    '1',
    'ORIGINAL',
    'INTERNAL_SYNTHETIC',
    '{"reduced_motion":true}'::jsonb,
    FALSE
  ),
  (
    '65a10000-0000-4000-8000-000000000003',
    'synth-demo-03',
    'Synthetic Demo Entry 03',
    'wheel-sim',
    'Entrada experimental sintética 03 para validação de catálogo isolado.',
    '1.0.0',
    'EXPERIMENTAL',
    '/demo/synth-03',
    'assets/synth-03/thumb.png',
    '{"theme":"amber","synthetic":true}'::jsonb,
    '1',
    'ORIGINAL',
    'INTERNAL_SYNTHETIC',
    '{"reduced_motion":true}'::jsonb,
    FALSE
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO presentation.asset_references (
  id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size, asset_version, license_name, provenance, metadata
)
SELECT v.id, d.id, v.asset_key, v.asset_kind, v.relative_path, v.sha256_hex, v.byte_size, '1', 'INTERNAL_SYNTHETIC', 'ORIGINAL', '{"synthetic":true}'::jsonb
FROM (
  VALUES
    ('75a10000-0000-4000-8000-000000000001'::uuid, 'synth-demo-01', 'thumbnail', 'image', 'assets/synth-01/thumb.png', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 2048::bigint),
    ('75a10000-0000-4000-8000-000000000002'::uuid, 'synth-demo-02', 'thumbnail', 'image', 'assets/synth-02/thumb.png', 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210', 2048::bigint),
    ('75a10000-0000-4000-8000-000000000003'::uuid, 'synth-demo-03', 'thumbnail', 'image', 'assets/synth-03/thumb.png', 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789', 2048::bigint)
) AS v(id, slug, asset_key, asset_kind, relative_path, sha256_hex, byte_size)
JOIN presentation.demo_catalog_entries d ON d.slug = v.slug
ON CONFLICT (demo_entry_id, asset_key, asset_version) DO NOTHING;

COMMIT;
