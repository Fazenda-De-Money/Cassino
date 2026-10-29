import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('Standard Webhooks v1: Assinatura, Rotação Multi-Chave, Replay, Ordem e Compatibilidade', () => {
  const mock = new FinancialCoreMockServer();
  let ctx: CoreZeroContext;
  let userId: string;

  beforeAll(async () => {
    const fcUrl = await mock.start();
    const initialWhSec = `whsec_${Buffer.from('sim_only_std_webhook_v1_secret_01').toString('base64')}`;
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
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: initialWhSec
    });
    ctx = await buildApp({ config });
    userId = ctx.auth.register({
      email: 'std-webhooks@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'corr_std_reg'
    }).id;
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
  });

  it('aceita entrega Standard Webhooks válida, deduplica duplicados e preserva efeito após evento fora de ordem', async () => {
    const op = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 3200,
      idempotencyKey: 'idem-std-1',
      correlationId: 'corr_std_op1',
      simulationMode: 'delayed_confirm'
    });
    ctx.webhookTestProvider.setRemoteState(op.providerTxId!, 'CONFIRMED');

    const confEnv = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_std_conf_01',
      webhookId: 'msg_std_01',
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 3200
    });

    const first = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': confEnv.webhookId,
        'webhook-timestamp': confEnv.webhookTimestamp,
        'webhook-signature': confEnv.webhookSignature
      },
      payload: confEnv.rawBody.toString('utf8')
    });
    expect(first.statusCode).toBe(202);

    // Duplicado idempotente
    const dup = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': confEnv.webhookId,
        'webhook-timestamp': confEnv.webhookTimestamp,
        'webhook-signature': confEnv.webhookSignature
      },
      payload: confEnv.rawBody.toString('utf8')
    });
    expect(dup.statusCode).toBe(200);
    await ctx.webhookWorker.processNextBatch(10);

    // Evento atrasado (processing fora de ordem após confirmed) não regride o estado CONFIRMED
    const procEnv = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_std_proc_late_01',
      webhookId: 'msg_std_02',
      eventType: 'payment.processing',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 3200
    });
    const lateRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': procEnv.webhookId,
        'webhook-timestamp': procEnv.webhookTimestamp,
        'webhook-signature': procEnv.webhookSignature
      },
      payload: procEnv.rawBody.toString('utf8')
    });
    expect(lateRes.statusCode).toBe(202);
    await ctx.webhookWorker.processNextBatch(10);

    expect(ctx.payments.getOperation(op.id).state).toBe('CONFIRMED');
    expect((await ctx.financialCoreClient!.getWalletByOwner(userId, 'FCRED'))?.available_balance).toBe(3200);
  });

  it('rejeita assinatura inválida, timestamp expirado (>300s), payload >64KiB e suporta rotação zero-downtime + modo legado', async () => {
    const op = await ctx.payments.createIntent({
      userId,
      provider: 'webhook_test',
      amountMinor: 1100,
      idempotencyKey: 'idem-std-2',
      correlationId: 'corr_std_op2',
      simulationMode: 'delayed_confirm'
    });

    // 1. Assinatura adulterada -> 401
    const badSig = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_std_bad_01',
      eventType: 'payment.processing',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 1100,
      tamperSignature: true
    });
    const badRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': badSig.webhookId,
        'webhook-timestamp': badSig.webhookTimestamp,
        'webhook-signature': badSig.webhookSignature
      },
      payload: badSig.rawBody.toString('utf8')
    });
    expect(badRes.statusCode).toBe(401);

    // 2. Timestamp expirado fora da janela de 300s -> 401
    const expiredEnv = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_std_exp_01',
      eventType: 'payment.processing',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 1100,
      timestampSec: Math.floor(Date.now() / 1000) - 900
    });
    const expRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': expiredEnv.webhookId,
        'webhook-timestamp': expiredEnv.webhookTimestamp,
        'webhook-signature': expiredEnv.webhookSignature
      },
      payload: expiredEnv.rawBody.toString('utf8')
    });
    expect(expRes.statusCode).toBe(401);

    // 3. Assina com v1 antes de rotacionar -> v1 permanece aceita durante GRACE e rejeitada após REVOKED
    const preRotEnv = ctx.webhookTestProvider.buildStandardWebhookEnvelope({
      eventId: 'evt_std_grace_01',
      eventType: 'payment.processing',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 1100
    });
    const nextSec = `whsec_${Buffer.from('sim_only_std_webhook_v2_secret_02').toString('base64')}`;
    ctx.secrets.rotateKey('webhook:webhook_test', 'v2', nextSec);

    const graceAccepted = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': preRotEnv.webhookId,
        'webhook-timestamp': preRotEnv.webhookTimestamp,
        'webhook-signature': preRotEnv.webhookSignature
      },
      payload: preRotEnv.rawBody.toString('utf8')
    });
    expect(graceAccepted.statusCode).toBe(202);

    ctx.secrets.revokeKey('webhook:webhook_test', 'v1');
    const revokedRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'webhook-id': preRotEnv.webhookId,
        'webhook-timestamp': preRotEnv.webhookTimestamp,
        'webhook-signature': preRotEnv.webhookSignature
      },
      payload: preRotEnv.rawBody.toString('utf8')
    });
    expect(revokedRes.statusCode).toBe(401);

    // 4. Payload acima de 64 KiB -> rejeitado diretamente
    const huge = Buffer.alloc(66000, 'a');
    const tooLarge = ctx.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: huge,
      signatureHeader: undefined,
      standardWebhook: { webhookId: 'msg_big', webhookTimestamp: '1', webhookSignature: 'v1,AA==' },
      sourceIp: '127.0.0.1',
      requestId: 'req_big'
    });
    expect(tooLarge.status).toBe('rejected');

    // 5. Compatibilidade retroativa com header legado X-CoreZero-Signature usando v2
    const legacyEnv = ctx.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_legacy_after_std',
      eventType: 'payment.processing',
      operationId: op.id,
      providerTxId: op.providerTxId!,
      amountMinor: 1100
    });
    const legacyRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/webhook_test',
      headers: {
        'content-type': 'application/json',
        'x-corezero-signature': legacyEnv.signatureHeader,
        'x-event-id': legacyEnv.eventId
      },
      payload: legacyEnv.rawBody.toString('utf8')
    });
    expect(legacyRes.statusCode).toBe(202);
  });
});
