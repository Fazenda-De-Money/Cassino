import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { claimBatchWithLease, reclaimExpiredLeases } from '../../src/webhooks/lease.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('QA Recovery: Lease Expirada, DLQ Replay e Reconciliação Pós-Falha', () => {
  const mock = new FinancialCoreMockServer();
  let ctx: CoreZeroContext;
  let userId: string;
  let adminId: string;

  beforeAll(async () => {
    const fcUrl = await mock.start();
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: ':memory:',
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: fcUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      FINANCIAL_CORE_MAX_RETRIES: '0',
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: 'sim_only_recovery_qa_2026'
    });
    ctx = await buildApp({ config });
    userId = ctx.auth.register({
      email: 'qa-recovery@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'corr_qa_rec'
    }).id;
    adminId = ctx.auth.register({
      email: 'qa-recovery-adm@corezero.local',
      password: 'StrongPassword!99',
      role: 'admin',
      allowPrivilegedBootstrap: true,
      correlationId: 'corr_qa_rec_adm'
    }).id;
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
  });

  it('recupera lease expirada + replay de DLQ e reconcilia com divergência zero no Financial Core mock', async () => {
    const op = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 2500,
      idempotencyKey: 'idem-qa-rec-1',
      correlationId: 'corr_qa_op1',
      simulationMode: 'delayed_confirm'
    });
    expect(op.providerTxId).toBeTruthy();
    ctx.webhookTestProvider.setRemoteState(op.providerTxId!, 'CONFIRMED');

    const env = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_qa_rec_01',
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 2500,
      simulateTransientWorkerError: true
    });
    const ingested = ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env.rawBody,
      signatureHeader: env.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: 'req_qa_rec_1'
    });
    expect(ingested.status).toBe('accepted');

    // Simula worker que obteve lease e travou antes de concluir
    const t0 = Date.now();
    const claimed = claimBatchWithLease(ctx.db, {
      workerId: 'wrk_qa_crashed',
      limit: 5,
      dueBeforeMs: t0,
      leaseNowMs: t0,
      leaseDurationMs: 100
    });
    expect(claimed).toHaveLength(1);

    const tReclaim = t0 + 500;
    const reclaimed = reclaimExpiredLeases(ctx.db, { nowMs: tReclaim, baseBackoffMs: 10 });
    expect(reclaimed.requeued).toBe(1);

    // Força tentativas até enviar o job para DLQ (simulateTransientError = true)
    let cursorMs = tReclaim + 100;
    for (let i = 0; i < 6; i++) {
      await ctx.webhookWorker.processNextBatch(5, cursorMs, cursorMs);
      cursorMs += 60000;
    }

    const dlqItems = ctx.webhookWorker.listDlq('OPEN') as Array<{ id: string }>;
    expect(dlqItems.length).toBe(1);

    ctx.webhookWorker.replayDlqItem(dlqItems[0]!.id, adminId, 'corr_qa_replay_1');
    await ctx.webhookWorker.processNextBatch(5, cursorMs + 100, cursorMs + 100);

    const recon = await ctx.reconciliation.run();
    expect(recon.unexplainedDivergences).toBe(0);

    const wallet = await ctx.financialCoreClient!.getWalletByOwner(userId, 'FCRED');
    expect(wallet?.available_balance).toBe(2500);
  });
});
