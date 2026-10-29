import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('Webhooks: Idempotência Pós-Restart, Ordenação e Falha Parcial', () => {
  const mock = new FinancialCoreMockServer();
  let tmpDir: string;
  let dbPath: string;
  const webhookSecret = 'sim_only_idem_guarantees_secret_2026';

  beforeAll(async () => {
    await mock.start();
    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-idem-'));
    dbPath = join(tmpDir, 'idem.sqlite');
  });

  afterAll(async () => {
    await mock.stop();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  function makeAppOpts() {
    return {
      config: loadConfig({
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DB_PATH: dbPath,
        LOG_LEVEL: 'error',
        LEDGER_MODE: 'financial_core',
        FINANCIAL_CORE_BASE_URL: mock.baseUrl,
        FINANCIAL_CORE_API_KEY: mock.clientKey,
        FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
        FINANCIAL_CORE_MAX_RETRIES: '0'
      }),
      secretOverrides: {
        'webhook:webhook_test': webhookSecret,
        session_pepper: 'sim_only_restart_pepper_2026'
      }
    };
  }

  it('mantém efeito exatamente uma vez após reinicialização completa em disco e eventos duplicados/fora de ordem', async () => {
    // Ciclo 1: cria operação, ingere confirmação imediata fora de ordem (sem processing prévio) e reinicia
    const ctx1 = await buildApp(makeAppOpts());
    const user = ctx1.auth.register({
      email: 'restart-idem@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'corr_ri_1'
    });
    const op = await ctx1.payments.createIntent({
      userId: user.id,
      provider: 'webhook_test',
      amountMinor: 2000,
      idempotencyKey: 'idem_restart_op_01',
      correlationId: 'corr_ri_op',
      simulationMode: 'delayed_confirm'
    });

    const confirmedEnv = ctx1.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_restart_conf_01',
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 2000
    });
    const r1 = ctx1.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: confirmedEnv.rawBody,
      signatureHeader: confirmedEnv.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: 'req_r1'
    });
    expect(r1.status).toBe('accepted');
    await ctx1.webhookWorker.drain();
    expect(ctx1.payments.getOperation(op.id).state).toBe('CONFIRMED');
    const firstTxId = ctx1.payments.getOperation(op.id).financialCoreTxId;
    await ctx1.close();

    // Ciclo 2 (pós-restart): reenvia mesmo evento E envia evento atrasado payment.processing E segundo eventId duplicado
    const ctx2 = await buildApp(makeAppOpts());
    try {
      const dupSameEvent = ctx2.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: confirmedEnv.rawBody,
        signatureHeader: confirmedEnv.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'req_dup_same'
      });
      expect(dupSameEvent.status).toBe('duplicate_ignored');

      const staleProcessingEnv = ctx2.webhookTestProvider.buildSignedEnvelope({
        eventId: 'evt_restart_stale_proc_01',
        eventType: 'payment.processing',
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 2000
      });
      ctx2.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: staleProcessingEnv.rawBody,
        signatureHeader: staleProcessingEnv.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'req_stale'
      });

      const dupNewEventId = ctx2.webhookTestProvider.buildSignedEnvelope({
        eventId: 'evt_restart_conf_02',
        eventType: 'payment.confirmed',
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 2000
      });
      ctx2.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: dupNewEventId.rawBody,
        signatureHeader: dupNewEventId.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'req_dup_new'
      });

      await ctx2.webhookWorker.drain();

      const staleRow = ctx2.db
        .prepare(`SELECT status FROM webhook_events WHERE event_id = 'evt_restart_stale_proc_01'`)
        .get() as { status: string };
      expect(staleRow.status).toBe('IGNORED_STALE');
      expect(ctx2.payments.getOperation(op.id).financialCoreTxId).toBe(firstTxId);

      // Confirma apenas 2000 no Financial Core (zero duplicação)
      const walletRes = await fetch(
        `${mock.baseUrl}/v1/owners/${encodeURIComponent(user.id)}/wallet?currency=FCRED`,
        { headers: { 'X-API-Key': mock.clientKey } }
      );
      const wallet = (await walletRes.json()) as { available_balance: number };
      expect(wallet.available_balance).toBe(2000);
    } finally {
      await ctx2.close();
    }
  });

  it('recupera processamento parcial quando Financial Core já efetivou grant antes de queda local', async () => {
    const ctx = await buildApp(makeAppOpts());
    try {
      const user = ctx.auth.login({
        email: 'restart-idem@corezero.local',
        password: 'StrongPassword!99',
        ip: '127.0.0.1',
        userAgent: 'vitest',
        correlationId: 'corr_partial_login'
      }).user;

      const op = await ctx.payments.createIntent({
        userId: user.id,
        provider: 'webhook_test',
        amountMinor: 900,
        idempotencyKey: 'idem_partial_fail_01',
        correlationId: 'corr_pf_01',
        simulationMode: 'delayed_confirm'
      });

      const env = ctx.webhookTestProvider.buildSignedEnvelope({
        eventId: 'evt_partial_fail_01',
        eventType: 'payment.confirmed',
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 900
      });
      ctx.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: env.rawBody,
        signatureHeader: env.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'req_pf'
      });

      // Simula perda de resposta HTTP APÓS commit do grant no Financial Core
      mock.faults.failNextGrantAfterCommit = true;
      await ctx.webhookWorker.drain();

      // Reexecuta/drena retry -> Financial Core responde Idempotent-Replay sem creditar novamente
      await ctx.webhookWorker.drain();
      expect(ctx.payments.getOperation(op.id).state).toBe('CONFIRMED');

      const walletRes = await fetch(
        `${mock.baseUrl}/v1/owners/${encodeURIComponent(user.id)}/wallet?currency=FCRED`,
        { headers: { 'X-API-Key': mock.clientKey } }
      );
      const wallet = (await walletRes.json()) as { available_balance: number };
      expect(wallet.available_balance).toBe(2900);
    } finally {
      await ctx.close();
    }
  });
});
