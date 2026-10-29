import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { claimBatchWithLease, getWebhookQueueStats, reclaimExpiredLeases } from '../../src/webhooks/lease.js';
import { WebhookWorker } from '../../src/webhooks/worker.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('WebhookWorker: Lease Expiration, Crash Recovery, Fencing & Concorrência', () => {
  const mock = new FinancialCoreMockServer();
  let ctx: CoreZeroContext;
  let userId: string;
  const logLines: string[] = [];

  beforeAll(async () => {
    const fcUrl = await mock.start();
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: ':memory:',
      LOG_LEVEL: 'debug',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: fcUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      FINANCIAL_CORE_MAX_RETRIES: '0',
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: 'sim_only_worker_rec_secret_2026'
    });
    ctx = await buildApp({
      config,
      logSink: (line) => logLines.push(line)
    });
    userId = ctx.auth.register({
      email: 'worker-rec@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'corr_reg_wr'
    }).id;
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
  });

  function ingestSigned(params: {
    eventId: string;
    operationId: string;
    providerTxId: string;
    amountMinor: number;
    eventType?: 'payment.confirmed' | 'payment.processing';
  }) {
    const signed = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: params.eventId,
      eventType: params.eventType ?? 'payment.confirmed',
      operationId: params.operationId,
      providerTxId: params.providerTxId,
      amountMinor: params.amountMinor
    });
    return ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: signed.rawBody,
      signatureHeader: signed.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: `req_${params.eventId}`
    });
  }

  it('recupera job preso em PROCESSING após queda do worker quando lease expira e evita clobber de worker zumbi', async () => {
    const op = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 2500,
      idempotencyKey: 'idem_lease_crash_01',
      correlationId: 'corr_lc_01',
      simulationMode: 'delayed_confirm'
    });

    ingestSigned({
      eventId: 'evt_lease_crash_01',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 2500
    });

    // Worker-crashed faz claim e "morre" sem finalizar
    const t0 = Date.now();
    const claimed = claimBatchWithLease(ctx.db, {
      workerId: 'wrk_crashed',
      limit: 5,
      dueBeforeMs: t0,
      leaseNowMs: t0,
      leaseDurationMs: 100
    });
    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.fencing_token).toBe(1);

    // Avança relógio além da expiração do lease (100ms) -> reclaim move para RETRYING
    const tAfterExpiry = t0 + 500;
    const reclaimed = reclaimExpiredLeases(ctx.db, { nowMs: tAfterExpiry, baseBackoffMs: 10 });
    expect(reclaimed.requeued).toBe(1);

    // Após curto intervalo do backoff com jitter, worker saudável retoma e conclui
    const processed = await ctx.webhookWorker.processNextBatch(10, tAfterExpiry + 100);
    expect(processed).toBe(1);

    const updatedOp = ctx.payments.getOperation(op.id);
    expect(updatedOp.state).toBe('CONFIRMED');
    expect(updatedOp.financialCoreTxId).toBeTruthy();

    const jobRow = ctx.db
      .prepare(`SELECT status, reclaimed_count, fencing_token FROM webhook_jobs WHERE id = ?`)
      .get(claimed[0]!.id) as { status: string; reclaimed_count: number; fencing_token: number };
    expect(jobRow.status).toBe('DONE');
    expect(jobRow.reclaimed_count).toBe(1);
    expect(jobRow.fencing_token).toBe(2);

    // Worker zumbi tenta gravar usando fencing_token antigo (=1) -> bloqueado silenciosamente
    const workerAny = ctx.webhookWorker as unknown as {
      markEventFailed: (job: typeof claimed[0], code: string, reason: string, attempts: number) => void;
    };
    workerAny.markEventFailed(claimed[0]!, 'ZOMBIE_ERROR', 'should_be_ignored', 2);

    const jobAfterZombie = ctx.db
      .prepare(`SELECT status FROM webhook_jobs WHERE id = ?`)
      .get(claimed[0]!.id) as { status: string };
    expect(jobAfterZombie.status).toBe('DONE');
    expect(logLines.some((l) => l.includes('webhook.stale_lease_write_blocked'))).toBe(true);
  });

  it('garante execução única em 4 workers concorrentes no mesmo SQLite', async () => {
    const ops = [];
    for (let i = 0; i < 4; i++) {
      const op = await ctx.payments.createIntent({
        userId,
        provider: 'webhook_test',
        amountMinor: 1000,
        idempotencyKey: `idem_conc_worker_${i}`,
        correlationId: `corr_cw_${i}`,
        simulationMode: 'delayed_confirm'
      });
      ops.push(op);
      ingestSigned({
        eventId: `evt_conc_worker_${i}`,
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 1000
      });
    }

    const workers = [1, 2, 3, 4].map(
      (n) =>
        new WebhookWorker(ctx.db, ctx.payments, ctx.risk, ctx.logger, {
          workerId: `wrk_pool_${n}`,
          leaseDurationMs: 5000
        })
    );

    const counts = await Promise.all(workers.map((w) => w.processNextBatch(10)));
    const totalProcessed = counts.reduce((acc, c) => acc + c, 0);
    expect(totalProcessed).toBe(4);

    for (const op of ops) {
      expect(ctx.payments.getOperation(op.id).state).toBe('CONFIRMED');
    }

    // Saldo no Financial Core = 2500 (teste anterior) + 4 * 1000 = 6500
    const walletRes = await fetch(
      `${mock.baseUrl}/v1/owners/${encodeURIComponent(userId)}/wallet?currency=FCRED`,
      { headers: { 'X-API-Key': mock.clientKey } }
    );
    const wallet = (await walletRes.json()) as { available_balance: number };
    expect(wallet.available_balance).toBe(6500);
  });

  it('move jobs para DLQ quando lease expira além de max_attempts e após falhas 503 repetidas do Financial Core', async () => {
    const opA = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 300,
      idempotencyKey: 'idem_dlq_lease_exhaust',
      correlationId: 'corr_dle',
      simulationMode: 'delayed_confirm'
    });
    ingestSigned({
      eventId: 'evt_dlq_lease_exhaust',
      operationId: opA.id,
      providerTxId: opA.providerTxId,
      amountMinor: 300
    });

    const t = Date.now();
    // Simula 3 quedas seguidas atingindo max_attempts = 3
    for (let round = 0; round < 3; round++) {
      const now = t + round * 1000;
      const batch = claimBatchWithLease(ctx.db, {
        workerId: `wrk_dead_${round}`,
        limit: 1,
        dueBeforeMs: now + 500,
        leaseNowMs: now,
        leaseDurationMs: 50
      });
      expect(batch).toHaveLength(1);
      reclaimExpiredLeases(ctx.db, { nowMs: now + 100, baseBackoffMs: 1 });
    }

    const dlqLease = ctx.webhookWorker
      .listDlq('OPEN')
      .find((item) => item.event_id === 'evt_dlq_lease_exhaust');
    expect(dlqLease).toBeDefined();
    expect(dlqLease?.error_code).toBe('LEASE_EXPIRED_MAX_ATTEMPTS');

    // Testa erro transitório do Financial Core esgotando max_attempts -> DLQ
    const opB = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 400,
      idempotencyKey: 'idem_dlq_fc_503',
      correlationId: 'corr_fc503',
      simulationMode: 'delayed_confirm'
    });
    ingestSigned({
      eventId: 'evt_dlq_fc_503',
      operationId: opB.id,
      providerTxId: opB.providerTxId,
      amountMinor: 400
    });

    for (let attempt = 0; attempt < 3; attempt++) {
      mock.faults.nextStatusOverride = {
        pathPrefix: '/v1/grants',
        status: 503,
        code: 'fc_overloaded',
        error: 'temporary outage'
      };
      await ctx.webhookWorker.processNextBatch(5, Date.now(), Number.MAX_SAFE_INTEGER);
    }

    const stats = getWebhookQueueStats(ctx.db);
    expect(stats.openDlq).toBeGreaterThanOrEqual(2);
    const dlqFc = ctx.webhookWorker
      .listDlq('OPEN')
      .find((item) => item.event_id === 'evt_dlq_fc_503');
    expect(dlqFc?.error_code).toBe('fc_overloaded');
  });
});
