import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('Integração SSoT: PaymentService + Financial Core (Mock OpenAPI)', () => {
  const mock = new FinancialCoreMockServer();
  let ctx: CoreZeroContext;
  let token: string;
  let userId: string;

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
      FINANCIAL_CORE_TIMEOUT_MS: '800',
      FINANCIAL_CORE_MAX_RETRIES: '2',
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: 'sim_only_fc_int_webhook_secret_2026'
    });
    ctx = await buildApp({ config });

    const reg = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'fc-player@corezero.local', password: 'StrongPassword!99' }
    });
    expect(reg.statusCode).toBe(201);
    const body = reg.json<{ user: { id: string } }>();
    userId = body.user.id;

    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'fc-player@corezero.local', password: 'StrongPassword!99' }
    });
    expect(login.statusCode).toBe(200);
    token = login.json<{ token: string }>().token;
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
  });

  it('liquida confirmação exclusivamente no Financial Core com financial_core_tx_id rastreável e zero crédito no SQLite local', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'mock',
        amountMinor: 4500,
        idempotencyKey: 'idem_fc_grant_01',
        simulationMode: 'immediate_confirm'
      }
    });
    expect(res.statusCode).toBe(201);
    const op = res.json<{
      operation: {
        id: string;
        state: string;
        ledgerMode: string;
        financialCoreWalletId: string | null;
        financialCoreTxId: string | null;
      };
    }>().operation;

    expect(op.state).toBe('CONFIRMED');
    expect(op.ledgerMode).toBe('financial_core');
    expect(op.financialCoreWalletId).toBeTruthy();
    expect(op.financialCoreTxId).toBeTruthy();

    const walletRes = await fetch(
      `${mock.baseUrl}/v1/owners/${encodeURIComponent(userId)}/wallet?currency=FCRED`,
      { headers: { 'X-API-Key': mock.clientKey } }
    );
    const wallet = (await walletRes.json()) as { available_balance: number };
    expect(wallet.available_balance).toBe(4500);

    // Ledger SQLite local permanece zerado no modo integrado
    expect(ctx.ledger.getUserBalance(userId).availableMinor).toBe(0);
    expect(() =>
      ctx.payments.confirmAndCreditAtomic({
        operationId: op.id,
        reason: 'forbidden',
        actor: 'test',
        correlationId: 'corr_forbidden'
      })
    ).toThrow(/proibido quando LEDGER_MODE=financial_core/i);
  });

  it('recupera resposta perdida após commit no Financial Core sem duplicar créditos e valida identidade em reexecução', async () => {
    mock.faults.failNextGrantAfterCommit = true;
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'mock',
        amountMinor: 1500,
        idempotencyKey: 'idem_fc_lost_resp_01',
        simulationMode: 'immediate_confirm'
      }
    });
    expect(res.statusCode).toBe(201);
    const op = res.json<{
      operation: { id: string; state: string; financialCoreTxId: string };
    }>().operation;
    expect(op.state).toBe('CONFIRMED');
    expect(op.financialCoreTxId).toBeTruthy();

    // Saldo total deve ser 4500 + 1500 = 6000 (nunca 7500)
    const walletRes = await fetch(
      `${mock.baseUrl}/v1/owners/${encodeURIComponent(userId)}/wallet?currency=FCRED`,
      { headers: { 'X-API-Key': mock.clientKey } }
    );
    const wallet = (await walletRes.json()) as { available_balance: number };
    expect(wallet.available_balance).toBe(6000);

    // Reexecução confirma identidade sem creditar novamente
    const reVerified = await ctx.payments.confirmAndCredit({
      operationId: op.id,
      reason: 'recheck',
      actor: 'test',
      correlationId: 'corr_recheck'
    });
    expect(reVerified.financialCoreTxId).toBe(op.financialCoreTxId);

    // Se o valor na transação remota divergir, recusa reexecução cegamente
    mock.tamperTransactionAmount(op.financialCoreTxId, 9999);
    await expect(
      ctx.payments.confirmAndCredit({
        operationId: op.id,
        reason: 'tampered',
        actor: 'test',
        correlationId: 'corr_tampered'
      })
    ).rejects.toThrow(/diverge/i);
    mock.tamperTransactionAmount(op.financialCoreTxId, 1500);
  });

  it('suporta cancelamento, conflito de payload idempotente, reversão no Financial Core e bloqueio sem fallback silencioso', async () => {
    // 1. Conflito de payload para mesma chave idempotente
    const delayed = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'mock',
        amountMinor: 1000,
        idempotencyKey: 'idem_fc_payload_check',
        simulationMode: 'delayed_confirm'
      }
    });
    expect(delayed.statusCode).toBe(201);
    const delayedOpId = delayed.json<{ operation: { id: string } }>().operation.id;

    const payloadConflict = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'mock',
        amountMinor: 1000,
        idempotencyKey: 'idem_fc_payload_check',
        simulationMode: 'immediate_confirm'
      }
    });
    expect(payloadConflict.statusCode).toBe(409);

    // 2. Cancelamento permitido enquanto PENDING
    const cancelled = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/payments/intents/${delayedOpId}/cancel`,
      headers: { authorization: `Bearer ${token}` }
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json<{ operation: { state: string } }>().operation.state).toBe('CANCELLED');

    // 3. Reversão via provider/webhook -> debitando no Financial Core
    const opForRev = await ctx.payments.createIntent({
      userId,
      provider: 'mock',
      amountMinor: 800,
      idempotencyKey: 'idem_fc_rev_01',
      correlationId: 'corr_rev',
      simulationMode: 'immediate_confirm'
    });
    expect(opForRev.state).toBe('CONFIRMED');
    expect(opForRev.financialCoreTxId).toBeTruthy();

    const reversed = await ctx.payments.reverseAndDebit({
      operationId: opForRev.id,
      reason: 'provider_reversal_test',
      actor: 'webhook:webhook_test',
      correlationId: 'corr_rev_exec'
    });
    expect(reversed.state).toBe('REVERSED');
    expect(reversed.financialCoreReversalTxId).toBeTruthy();

    // 4. Indisponibilidade total do Financial Core NÃO faz fallback silencioso local
    const offlineConfig = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: ':memory:',
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: 'http://127.0.0.1:59998',
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      FINANCIAL_CORE_TIMEOUT_MS: '250',
      FINANCIAL_CORE_MAX_RETRIES: '0'
    });
    const offlineCtx = await buildApp({ config: offlineConfig });
    try {
      const regOff = offlineCtx.auth.register({
        email: 'offline@corezero.local',
        password: 'StrongPassword!99',
        correlationId: 'corr_reg_off'
      });
      const pendingOp = await offlineCtx.payments.createIntent({
        userId: regOff.id,
        provider: 'webhook_test',
        amountMinor: 500,
        idempotencyKey: 'idem_fc_no_fallback',
        correlationId: 'corr_nf',
        simulationMode: 'delayed_confirm'
      });
      await expect(
        offlineCtx.payments.confirmAndCredit({
          operationId: pendingOp.id,
          reason: 'must_fail_without_fallback',
          actor: 'test',
          correlationId: 'corr_nf_exec'
        })
      ).rejects.toThrow();
      expect(offlineCtx.payments.getOperation(pendingOp.id).state).not.toBe('CONFIRMED');
      expect(offlineCtx.ledger.getUserBalance(regOff.id).availableMinor).toBe(0);
    } finally {
      await offlineCtx.close();
    }
  });
});
