import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { signAdminStepUp } from '../../src/security/stepup.js';

const LIVE_ENABLED = process.env.LIVE_FINANCIAL_CORE_TESTS === '1';
const describeLive = LIVE_ENABLED ? describe : describe.skip;

describeLive('Live Financial Core Integration (127.0.0.1:8080 — Modo Efetivo FCRED)', () => {
  let tmpDir: string;
  let ctx: CoreZeroContext;
  let adminId: string;
  let adminToken: string;
  let playerAId: string;
  let playerAToken: string;
  let playerBToken: string;
  let playerBId: string;
  const runSuffix = randomUUID().slice(0, 8);

  beforeAll(async () => {
    const baseUrl = process.env.FINANCIAL_CORE_BASE_URL ?? 'http://127.0.0.1:8080';
    const readyRes = await fetch(`${baseUrl}/readyz`, { signal: AbortSignal.timeout(2000) });
    if (!readyRes.ok) {
      throw new Error(`Financial Core real em ${baseUrl}/readyz não está pronto (${readyRes.status}).`);
    }

    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-live-fc-'));
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: join(tmpDir, 'live-payments.sqlite'),
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: baseUrl,
      FINANCIAL_CORE_API_KEY:
        process.env.FINANCIAL_CORE_API_KEY ?? process.env.CORE_ZERO_CLIENT_API_KEY,
      FINANCIAL_CORE_ADMIN_API_KEY:
        process.env.FINANCIAL_CORE_ADMIN_API_KEY ?? process.env.CORE_ZERO_ADMIN_API_KEY,
      FINANCIAL_CORE_CURRENCY: 'FCRED',
      FINANCIAL_CORE_MAX_RETRIES: '2',
      RATE_LIMIT_MAX: '500'
    });

    ctx = await buildApp({
      config,
      secretOverrides: {
        admin_stepup: 'sim_only_live_stepup_2026',
        backup_hmac: 'sim_only_live_backup_2026',
        'webhook:webhook_test': 'sim_only_live_webhook_2026'
      }
    });

    const adm = ctx.auth.register({
      email: `live-adm-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      role: 'admin',
      allowPrivilegedBootstrap: true,
      correlationId: `live_adm_${runSuffix}`
    });
    adminId = adm.id;
    adminToken = ctx.auth.login({
      email: `live-adm-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-live',
      correlationId: `live_adm_l_${runSuffix}`
    }).token;

    const regA = ctx.auth.register({
      email: `live-a-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      correlationId: `live_a_${runSuffix}`
    });
    playerAId = regA.id;
    playerAToken = ctx.auth.login({
      email: `live-a-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-live',
      correlationId: `live_a_l_${runSuffix}`
    }).token;

    const regB = ctx.auth.register({
      email: `live-b-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      correlationId: `live_b_${runSuffix}`
    });
    playerBId = regB.id;
    playerBToken = ctx.auth.login({
      email: `live-b-${runSuffix}@corezero.local`,
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-live',
      correlationId: `live_b_l_${runSuffix}`
    }).token;
  });

  afterAll(async () => {
    await ctx?.close();
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
  });

  it('valida operação fictícia, transação real no Financial Core, idempotência, reversão e isolamento', async () => {
    // 1. Cria intent fictícia isolada
    const intentRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${playerAToken}` },
      payload: {
        provider: 'webhook_test',
        amountMinor: 1200,
        idempotencyKey: `live-op1-${runSuffix}`,
        simulationMode: 'delayed_confirm'
      }
    });
    expect(intentRes.statusCode).toBe(201);
    const op = intentRes.json<{ operation: { id: string; providerTxId: string } }>().operation;
    ctx.webhookTestProvider.setRemoteState(op.providerTxId, 'CONFIRMED');

    // 2. Isolamento: playerB não pode acessar nem cancelar operação de playerA
    const crossRead = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/payments/intents/${op.id}`,
      headers: { authorization: `Bearer ${playerBToken}` }
    });
    expect(crossRead.statusCode).toBe(403);
    expect(await ctx.financialCoreClient!.getWalletByOwner(playerBId, 'FCRED')).toBeNull();

    // 3. Entrega webhook assinado + entrega duplicada -> liquidação única no Financial Core real
    const confEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: `evt_live_conf_${runSuffix}`,
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 1200
    });
    const wh1 = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': confEnv.signatureHeader,
        'x-event-id': confEnv.eventId
      },
      payload: confEnv.rawBody.toString('utf8')
    });
    expect(wh1.statusCode).toBe(202);

    const whDup = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': confEnv.signatureHeader,
        'x-event-id': confEnv.eventId
      },
      payload: confEnv.rawBody.toString('utf8')
    });
    expect(whDup.statusCode).toBe(200);

    await ctx.webhookWorker.processNextBatch(5);

    const confirmedOp = ctx.payments.getOperation(op.id);
    expect(confirmedOp.state).toBe('CONFIRMED');
    expect(confirmedOp.financialCoreTxId).toBeTruthy();
    expect(confirmedOp.ledgerMode).toBe('financial_core');

    // Confere transação e saldo reais diretamente no Financial Core (:8080)
    const fcTx = await ctx.financialCoreClient!.getTransaction(confirmedOp.financialCoreTxId!);
    expect(fcTx?.id).toBe(confirmedOp.financialCoreTxId);
    const walletConfirmed = await ctx.financialCoreClient!.getWalletByOwner(playerAId, 'FCRED');
    expect(walletConfirmed?.available_balance).toBe(1200);

    // 4. Reversão simulada -> estorno real no Financial Core retornando saldo para 0
    ctx.webhookTestProvider.setRemoteState(op.providerTxId, 'REVERSED');
    const revEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: `evt_live_rev_${runSuffix}`,
      eventType: 'payment.reversed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 1200
    });
    const revWh = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': revEnv.signatureHeader,
        'x-event-id': revEnv.eventId
      },
      payload: revEnv.rawBody.toString('utf8')
    });
    expect(revWh.statusCode).toBe(202);
    await ctx.webhookWorker.processNextBatch(5);

    const reversedOp = ctx.payments.getOperation(op.id);
    expect(reversedOp.state).toBe('REVERSED');
    expect(reversedOp.financialCoreReversalTxId).toBeTruthy();
    const walletReversed = await ctx.financialCoreClient!.getWalletByOwner(playerAId, 'FCRED');
    expect(walletReversed?.available_balance).toBe(0);

    // 5. Recuperação de eventos (erro transiente -> DLQ -> replay -> reversão de limpeza)
    const opRec = await ctx.payments.createIntent({
      userId: playerAId,
      provider: 'webhook_test',
      amountMinor: 500,
      idempotencyKey: `live-op2-${runSuffix}`,
      correlationId: `live_op2_${runSuffix}`,
      simulationMode: 'delayed_confirm'
    });
    ctx.webhookTestProvider.setRemoteState(opRec.providerTxId!, 'CONFIRMED');
    const failEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: `evt_live_dlq_${runSuffix}`,
      eventType: 'payment.confirmed',
      operationId: opRec.id,
      providerTxId: opRec.providerTxId!,
      amountMinor: 500,
      simulateTransientWorkerError: true
    });
    ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: failEnv.rawBody,
      signatureHeader: failEnv.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: `req_live_dlq_${runSuffix}`
    });

    let cursorMs = Date.now() + 100;
    for (let i = 0; i < 6; i++) {
      await ctx.webhookWorker.processNextBatch(5, cursorMs, cursorMs);
      cursorMs += 60000;
    }
    const dlqOpen = ctx.webhookWorker.listDlq('OPEN') as Array<{ id: string }>;
    expect(dlqOpen.length).toBe(1);

    ctx.webhookWorker.replayDlqItem(dlqOpen[0]!.id, adminId, `corr_live_rep_${runSuffix}`);
    await ctx.webhookWorker.processNextBatch(5, cursorMs + 100, cursorMs + 100);
    expect((await ctx.financialCoreClient!.getWalletByOwner(playerAId, 'FCRED'))?.available_balance).toBe(500);

    // Limpa crédito sintético via webhook reversal real
    ctx.webhookTestProvider.setRemoteState(opRec.providerTxId!, 'REVERSED');
    const cleanRevEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: `evt_live_clean_${runSuffix}`,
      eventType: 'payment.reversed',
      operationId: opRec.id,
      providerTxId: opRec.providerTxId!,
      amountMinor: 500
    });
    ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: cleanRevEnv.rawBody,
      signatureHeader: cleanRevEnv.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: `req_live_clean_${runSuffix}`
    });
    await ctx.webhookWorker.processNextBatch(5, cursorMs + 200, cursorMs + 200);
    expect((await ctx.financialCoreClient!.getWalletByOwner(playerAId, 'FCRED'))?.available_balance).toBe(0);

    // 6. Reconciliação cross-service administrativa contra Financial Core real (:8080)
    const stepUp = signAdminStepUp({
      secrets: ctx.secrets,
      userId: adminId,
      method: 'POST',
      path: '/api/v1/admin/reconciliation/run'
    });
    const reconRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/reconciliation/run',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'x-admin-stepup': stepUp
      }
    });
    expect(reconRes.statusCode).toBe(200);
    const recon = reconRes.json<{
      report: {
        unexplainedDivergences: number;
        financialCoreChecked: number;
        ledgerMode: string;
      };
    }>().report;
    expect(recon.ledgerMode).toBe('financial_core');
    expect(recon.financialCoreChecked).toBeGreaterThanOrEqual(2);
    expect(recon.unexplainedDivergences).toBe(0);
  });
});
