import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadFinancialCoreConfig } from '../../src/payments/financial-core/config.js';
import { HttpFinancialCoreAdapter } from '../../src/payments/financial-core/adapter.js';
import {
  FinancialCoreError,
  FinancialCoreReadyzSchema
} from '../../src/payments/financial-core/contracts.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';
import { assertOpenApiHasOperations, parseOpenApiSummary } from './openapi-validator.js';

describe('Contract Testing: OpenAPI 3.1.0 (Financial Core & Game Engine) + Stateful Lifecycle', () => {
  const mock = new FinancialCoreMockServer();
  let adapter: HttpFinancialCoreAdapter;

  const fcOpenApiPath = resolve(
    process.cwd(),
    '../core-zero-financial-core/api/openapi.yaml'
  );
  const geOpenApiPath = resolve(
    process.cwd(),
    '../core-zero-t02-game-engine/api/game-engine-openapi.yaml'
  );

  beforeAll(async () => {
    const baseUrl = await mock.start();
    adapter = new HttpFinancialCoreAdapter(
      loadFinancialCoreConfig({
        FINANCIAL_CORE_BASE_URL: baseUrl,
        FINANCIAL_CORE_API_KEY: mock.clientKey,
        FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
        FINANCIAL_CORE_CURRENCY: 'FCRED',
        FINANCIAL_CORE_MAX_RETRIES: '1'
      })
    );
  });

  afterAll(async () => {
    await mock.stop();
  });

  it('valida estrutura OpenAPI 3.1.0, rotas obrigatórias e securitySchemes de T1 e T2', () => {
    const fcSpec = parseOpenApiSummary(fcOpenApiPath);
    expect(fcSpec.version).toBe('3.1.0');
    expect(fcSpec.hasSecuritySchemes).toBe(true);
    expect(fcSpec.rawText).toContain('Idempotency-Key');
    assertOpenApiHasOperations(fcSpec, [
      { path: '/healthz', method: 'get' },
      { path: '/readyz', method: 'get' },
      { path: '/v1/wallets', method: 'post' },
      { path: '/v1/owners/{owner_id}/wallet', method: 'get' },
      { path: '/v1/grants', method: 'post' },
      { path: '/v1/transactions/{transaction_id}', method: 'get' },
      { path: '/v1/transactions/{transaction_id}/reverse', method: 'post' },
      { path: '/v1/reconciliations', method: 'post' },
      { path: '/v1/reconciliations', method: 'get' }
    ]);

    const geSpec = parseOpenApiSummary(geOpenApiPath);
    expect(geSpec.version).toBe('3.1.0');
    expect(geSpec.hasSecuritySchemes).toBe(true);
    assertOpenApiHasOperations(geSpec, [
      { path: '/healthz', method: 'get' },
      { path: '/readyz', method: 'get' },
      { path: '/v1/sessions', method: 'post' },
      { path: '/v1/rounds', method: 'post' },
      { path: '/v1/verify', method: 'post' }
    ]);
  });

  it('executa fluxo stateful producer-consumer (wallet -> grant -> replay -> reverse -> recon) e valida erros negativos do contrato', async () => {
    const ownerId = 'contract-user-01';
    const created = await adapter.getOrCreatePlayerWallet({
      ownerId,
      currency: 'FCRED',
      idempotencyKey: 'idem-ct-w-1'
    });
    expect(created.owner_id).toBe(ownerId);
    expect(created.currency).toBe('FCRED');

    const grant1 = await adapter.grantCredits({
      walletId: created.id,
      amount: 1800,
      idempotencyKey: 'idem-ct-g-1',
      referenceId: 'ct_op_01',
      description: 'contract_test_grant'
    });
    const grantReplay = await adapter.grantCredits({
      walletId: created.id,
      amount: 1800,
      idempotencyKey: 'idem-ct-g-1',
      referenceId: 'ct_op_01',
      description: 'contract_test_grant'
    });
    expect(grantReplay.data.id).toBe(grant1.data.id);

    // Conflito 409 ao reusar chave idempotente com payload divergente
    await expect(
      adapter.grantCredits({
        walletId: created.id,
        amount: 9999,
        idempotencyKey: 'idem-ct-g-1',
        referenceId: 'ct_op_01',
        description: 'contract_test_grant'
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    const fetched = await adapter.getTransaction(grant1.data.id);
    expect(fetched?.id).toBe(grant1.data.id);

    const rev = await adapter.reverseTransaction({
      transactionId: grant1.data.id,
      idempotencyKey: 'idem-ct-r-1',
      reason: 'contract_test_reversal'
    });
    expect(rev.data.transaction_type).toBe('REVERSAL');

    const walletAfter = await adapter.getWalletByOwner(ownerId, 'FCRED');
    expect(walletAfter?.available_balance).toBe(0);

    // Consulta de transação inexistente retorna null (404 tratado no adapter)
    expect(await adapter.getTransaction('00000000-0000-0000-0000-000000000000')).toBeNull();

    // Chamada administrativa sem chave admin falha explicitamente
    const noAdminAdapter = new HttpFinancialCoreAdapter(
      loadFinancialCoreConfig({
        FINANCIAL_CORE_BASE_URL: mock.baseUrl,
        FINANCIAL_CORE_API_KEY: mock.clientKey,
        FINANCIAL_CORE_MAX_RETRIES: '0'
      })
    );
    await expect(
      noAdminAdapter.grantCredits({
        walletId: created.id,
        amount: 100,
        idempotencyKey: 'idem-ct-no-adm-1',
        referenceId: 'ct_op_no_adm',
        description: 'must_fail'
      })
    ).rejects.toBeInstanceOf(FinancialCoreError);

    // Probe somente-leitura opcional em :8080/readyz caso ativo no host
    try {
      const liveReady = await fetch('http://127.0.0.1:8080/readyz', {
        signal: AbortSignal.timeout(600)
      });
      if (liveReady.ok) {
        const parsed = FinancialCoreReadyzSchema.safeParse(await liveReady.json());
        expect(parsed.success).toBe(true);
      }
    } catch {
      // Ambiente offline sem :8080 ativo continua hermeticamente aprovado
    }
  });
});
