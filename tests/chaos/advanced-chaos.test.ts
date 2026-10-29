import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { claimBatchWithLease, reclaimExpiredLeases } from '../../src/webhooks/lease.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';
import { ToxiproxyHarness } from './toxiproxy-harness.js';

describe('Advanced Chaos QA (Shopify Toxiproxy Loopback + SQLite Isolado)', () => {
  const mock = new FinancialCoreMockServer();
  const toxi = new ToxiproxyHarness();
  let tmpDir: string;
  let proxyUrl: string;
  let ctx: CoreZeroContext;
  let userId: string;

  beforeAll(async () => {
    const mockUrl = await mock.start();
    await toxi.start();
    const proxy = await toxi.createProxy('fc_chaos', mockUrl);
    proxyUrl = proxy.listenUrl;

    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-chaos-qa-'));
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: join(tmpDir, 'chaos.sqlite'),
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: proxyUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      FINANCIAL_CORE_TIMEOUT_MS: '250',
      FINANCIAL_CORE_MAX_RETRIES: '0',
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: 'sim_only_chaos_qa_2026'
    });
    ctx = await buildApp({ config });
    userId = ctx.auth.register({
      email: 'chaos-qa@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'corr_chaos_reg'
    }).id;
  });

  afterAll(async () => {
    await ctx?.close();
    await toxi.stop();
    await mock.stop();
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
  });

  it('sobrevive a latência alta/timeout, reset_peer, indisponibilidade total, lost-response, duplicado e lease expirado mantendo reconciliação=0', async () => {
    // 1. Latência acima de FINANCIAL_CORE_TIMEOUT_MS -> falha transiente explícita -> retry recupera sem duplicidade
    const op1 = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 2000,
      idempotencyKey: 'idem-chaos-1',
      correlationId: 'corr_chaos_1',
      simulationMode: 'delayed_confirm'
    });
    ctx.webhookTestProvider.setRemoteState(op1.providerTxId!, 'CONFIRMED');

    const env1 = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_chaos_01',
      eventType: 'payment.confirmed',
      operationId: op1.id,
      providerTxId: op1.providerTxId!,
      amountMinor: 2000
    });
    ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env1.rawBody,
      signatureHeader: undefined,
      standardWebhook: {
        webhookId: env1.webhookId,
        webhookTimestamp: env1.webhookTimestamp,
        webhookSignature: env1.webhookSignature
      },
      sourceIp: '127.0.0.1',
      requestId: 'req_chaos_1'
    });

    await toxi.addToxic('fc_chaos', {
      name: 'slow_downstream',
      type: 'latency',
      attributes: { latency: 450, jitter: 0 }
    });
    const t0 = Date.now();
    await ctx.webhookWorker.processNextBatch(5, t0, t0);
    expect(ctx.payments.getOperation(op1.id).state).toBe('PENDING');

    await toxi.removeToxic('fc_chaos', 'slow_downstream');
    await ctx.webhookWorker.processNextBatch(5, t0 + 60000, t0 + 60000);
    expect(ctx.payments.getOperation(op1.id).state).toBe('CONFIRMED');

    // 2. reset_peer + serviço indisponível (enabled: false) + lost response after commit
    const op2 = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 1500,
      idempotencyKey: 'idem-chaos-2',
      correlationId: 'corr_chaos_2',
      simulationMode: 'delayed_confirm'
    });
    ctx.webhookTestProvider.setRemoteState(op2.providerTxId!, 'CONFIRMED');

    await toxi.addToxic('fc_chaos', {
      name: 'tcp_reset',
      type: 'reset_peer',
      attributes: { timeout: 0 }
    });
    const env2 = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_chaos_02',
      eventType: 'payment.confirmed',
      operationId: op2.id,
      providerTxId: op2.providerTxId!,
      amountMinor: 1500
    });
    ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env2.rawBody,
      signatureHeader: undefined,
      standardWebhook: {
        webhookId: env2.webhookId,
        webhookTimestamp: env2.webhookTimestamp,
        webhookSignature: env2.webhookSignature
      },
      sourceIp: '127.0.0.1',
      requestId: 'req_chaos_2'
    });

    // Evento duplicado ignorado
    const dup2 = ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: env2.rawBody,
      signatureHeader: undefined,
      standardWebhook: {
        webhookId: env2.webhookId,
        webhookTimestamp: env2.webhookTimestamp,
        webhookSignature: env2.webhookSignature
      },
      sourceIp: '127.0.0.1',
      requestId: 'req_chaos_2_dup'
    });
    expect(dup2.status).toBe('duplicate_ignored');

    // Worker crash mid-lease sob reset_peer + indisponibilidade total
    const claimed = claimBatchWithLease(ctx.db, {
      workerId: 'wrk_chaos_crashed',
      limit: 5,
      dueBeforeMs: t0 + 100000,
      leaseNowMs: t0 + 100000,
      leaseDurationMs: 100
    });
    expect(claimed).toHaveLength(1);

    await toxi.setProxyEnabled('fc_chaos', false);
    const readyDisabled = await ctx.financialCoreClient!.probeReadiness();
    expect(readyDisabled.reachable).toBe(false);

    // Restaura conectividade TCP, reclama lease expirado e força lost-response pós-commit no FC mock
    await toxi.removeToxic('fc_chaos', 'tcp_reset');
    await toxi.setProxyEnabled('fc_chaos', true);

    const tReclaim = t0 + 101000;
    const reclaimed = reclaimExpiredLeases(ctx.db, { nowMs: tReclaim, baseBackoffMs: 10 });
    expect(reclaimed.requeued).toBe(1);

    mock.faults.failNextGrantAfterCommit = true;
    await ctx.webhookWorker.processNextBatch(5, tReclaim + 50, tReclaim + 50);
    // Re-execução idempotente vincula a transação já confirmada no Financial Core
    await ctx.webhookWorker.processNextBatch(5, tReclaim + 60000, tReclaim + 60000);

    const finalOp2 = ctx.payments.getOperation(op2.id);
    expect(finalOp2.state).toBe('CONFIRMED');

    const recon = await ctx.reconciliation.run();
    expect(recon.unexplainedDivergences).toBe(0);
    expect((await ctx.financialCoreClient!.getWalletByOwner(userId, 'FCRED'))?.available_balance).toBe(3500);
  });
});
