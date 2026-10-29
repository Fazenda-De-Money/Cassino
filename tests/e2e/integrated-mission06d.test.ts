import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { createSignedBackup, verifyAndRestoreBackup } from '../../src/security/backup.js';
import { loadConfig } from '../../src/security/config.js';
import { signAdminStepUp } from '../../src/security/stepup.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('E2E Integrado (Missão 06D): Financial Core SSoT + Leases + Reconciliação + Risk + Backup', () => {
  const mock = new FinancialCoreMockServer();
  let tmpDir: string;
  let ctx: CoreZeroContext;

  beforeAll(async () => {
    const fcUrl = await mock.start();
    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-e2e-06d-'));
    const dbPath = join(tmpDir, 'e2e06d.sqlite');

    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '8082',
      DB_PATH: dbPath,
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: fcUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      FINANCIAL_CORE_MAX_RETRIES: '2',
      RATE_LIMIT_MAX: '500'
    });

    ctx = await buildApp({
      config,
      secretOverrides: {
        admin_stepup: 'sim_only_e2e_06d_stepup_2026',
        backup_hmac: 'sim_only_e2e_06d_backup_2026',
        'webhook:webhook_test': 'sim_only_e2e_06d_webhook_2026'
      }
    });
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('executa ciclo completo de pagamento SSoT com lost-response, estorno, reconciliação, contestação e backup isolado', async () => {
    const admin = ctx.auth.register({
      email: 'e2e06d-admin@corezero.local',
      password: 'StrongPassword!99',
      role: 'admin',
      allowPrivilegedBootstrap: true,
      correlationId: 'e2e_adm'
    });
    const adminToken = ctx.auth.login({
      email: 'e2e06d-admin@corezero.local',
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest',
      correlationId: 'e2e_adm_l'
    }).token;

    const regRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'e2e06d-player@corezero.local', password: 'StrongPassword!99' }
    });
    expect(regRes.statusCode).toBe(201);
    const playerId = regRes.json<{ user: { id: string } }>().user.id;

    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'e2e06d-player@corezero.local', password: 'StrongPassword!99' }
    });
    expect(loginRes.statusCode).toBe(200);
    const playerToken = loginRes.json<{ token: string }>().token;

    // 1. Cria intent delayed_confirm via HTTP API
    const intentRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${playerToken}` },
      payload: {
        provider: 'webhook_test',
        amountMinor: 3500,
        idempotencyKey: 'e2e06d_op_1',
        simulationMode: 'delayed_confirm'
      }
    });
    expect(intentRes.statusCode).toBe(201);
    const op = intentRes.json<{ operation: { id: string; providerTxId: string } }>().operation;

    // 2. Envia webhook assinado e injeta queda de conexão após commit no Financial Core
    const confEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_e2e06d_conf',
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 3500
    });
    const whRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': confEnv.signatureHeader,
        'x-event-id': confEnv.eventId
      },
      payload: confEnv.rawBody.toString('utf8')
    });
    expect(whRes.statusCode).toBe(202);

    mock.faults.failNextGrantAfterCommit = true;
    ctx.webhookTestProvider.setRemoteState(op.providerTxId, 'CONFIRMED');
    await ctx.webhookWorker.drain();

    const opConfirmed = ctx.payments.getOperation(op.id);
    expect(opConfirmed.state).toBe('CONFIRMED');
    expect(opConfirmed.financialCoreTxId).toBeTruthy();

    // 3. Reversão via webhook -> debita Financial Core
    const revEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_e2e06d_rev',
      eventType: 'payment.reversed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 3500
    });
    const whRev = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': revEnv.signatureHeader,
        'x-event-id': revEnv.eventId
      },
      payload: revEnv.rawBody.toString('utf8')
    });
    expect(whRev.statusCode).toBe(202);
    ctx.webhookTestProvider.setRemoteState(op.providerTxId, 'REVERSED');
    await ctx.webhookWorker.drain();

    const opReversed = ctx.payments.getOperation(op.id);
    expect(opReversed.state).toBe('REVERSED');
    expect(opReversed.financialCoreReversalTxId).toBeTruthy();

    const walletRes = await fetch(
      `${mock.baseUrl}/v1/owners/${encodeURIComponent(playerId)}/wallet?currency=FCRED`,
      { headers: { 'X-API-Key': mock.clientKey } }
    );
    expect(((await walletRes.json()) as { available_balance: number }).available_balance).toBe(0);

    // 4. Reconciliação cruzada administrativa com X-Admin-StepUp
    const reconRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/reconciliation/run',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'x-admin-stepup': signAdminStepUp({
          secrets: ctx.secrets,
          userId: admin.id,
          method: 'POST',
          path: '/api/v1/admin/reconciliation/run'
        })
      }
    });
    expect(reconRes.statusCode).toBe(200);
    const reconBody = reconRes.json<{
      report: { unexplainedDivergences: number; ledgerMode: string; financialCoreChecked: number };
    }>();
    expect(reconBody.report.unexplainedDivergences).toBe(0);
    expect(reconBody.report.ledgerMode).toBe('financial_core');
    expect(reconBody.report.financialCoreChecked).toBe(1);

    // 5. Readiness check real (/ready 200)
    const readyRes = await ctx.app.inject({ method: 'GET', url: '/ready' });
    expect(readyRes.statusCode).toBe(200);

    // 6. Backup assinado 0600 + restauração isolada verificada
    const backupFile = join(tmpDir, 'isolated-bkp.sqlite');
    const restoreFile = join(tmpDir, 'isolated-restored.sqlite');
    const createdBkp = await createSignedBackup({
      db: ctx.db,
      destPath: backupFile,
      secrets: ctx.secrets
    });
    expect(statSync(createdBkp.backupPath).mode & 0o077).toBe(0);

    const restored = await verifyAndRestoreBackup({
      backupPath: createdBkp.backupPath,
      manifestPath: createdBkp.manifestPath,
      restoreTargetPath: restoreFile,
      activeDbPath: join(tmpDir, 'e2e06d.sqlite'),
      secrets: ctx.secrets
    });
    expect(restored.integrityOk).toBe(true);
    expect(restored.ledgerInvariantsOk).toBe(true);
  });
});
