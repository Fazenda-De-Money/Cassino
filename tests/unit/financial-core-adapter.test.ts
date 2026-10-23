import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpFinancialCoreAdapter } from '../../src/payments/financial-core/adapter.js';
import {
  assertLoopbackFinancialCoreUrl,
  loadFinancialCoreConfig
} from '../../src/payments/financial-core/config.js';
import {
  FinancialCoreError,
  FinancialCoreInvalidResponseError
} from '../../src/payments/financial-core/contracts.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('HttpFinancialCoreAdapter & Anti-SSRF', () => {
  const mock = new FinancialCoreMockServer();
  let adapter: HttpFinancialCoreAdapter;

  beforeAll(async () => {
    const baseUrl = await mock.start();
    adapter = new HttpFinancialCoreAdapter(
      loadFinancialCoreConfig({
        FINANCIAL_CORE_BASE_URL: baseUrl,
        FINANCIAL_CORE_TIMEOUT_MS: '800',
        FINANCIAL_CORE_MAX_RETRIES: '2',
        FINANCIAL_CORE_API_KEY: mock.clientKey,
        FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey
      })
    );
  });

  afterAll(async () => {
    await mock.stop();
  });

  it('recusa URLs não-loopback e com credenciais embutidas (anti-SSRF)', () => {
    expect(() => assertLoopbackFinancialCoreUrl('http://169.254.169.254/latest')).toThrow(/loopback/i);
    expect(() => assertLoopbackFinancialCoreUrl('https://evil.example:8080')).toThrow(/loopback/i);
    expect(() => assertLoopbackFinancialCoreUrl('http://user:pass@127.0.0.1:8080')).toThrow(/Credenciais/i);
    expect(assertLoopbackFinancialCoreUrl('http://127.0.0.1:8080/')).toBe('http://127.0.0.1:8080');
  });

  it('cria carteira, concede créditos e estorna de forma idempotente', async () => {
    const wallet = await adapter.getOrCreatePlayerWallet({
      ownerId: 'usr_fc_01',
      idempotencyKey: 'w_usr_fc_01'
    });
    expect(wallet.currency).toBe('FCRED');
    expect(wallet.available_balance).toBe(0);

    const grant1 = await adapter.grantCredits({
      walletId: wallet.id,
      amount: 5000,
      referenceId: 'pay_unit_01',
      idempotencyKey: 'grant_pay_unit_01'
    });
    expect(grant1.idempotentReplay).toBe(false);
    expect(grant1.data.transaction_type).toBe('GRANT');

    const grantReplay = await adapter.grantCredits({
      walletId: wallet.id,
      amount: 5000,
      referenceId: 'pay_unit_01',
      idempotencyKey: 'grant_pay_unit_01'
    });
    expect(grantReplay.idempotentReplay).toBe(true);
    expect(grantReplay.data.id).toBe(grant1.data.id);

    const fetchedWallet = await adapter.getWalletByOwner('usr_fc_01');
    expect(fetchedWallet?.available_balance).toBe(5000);

    const reversal = await adapter.reverseTransaction({
      transactionId: grant1.data.id,
      idempotencyKey: 'rev_pay_unit_01',
      reason: 'test_reversal'
    });
    expect(reversal.data.transaction_type).toBe('REVERSAL');
    expect(reversal.data.reversed_transaction_id).toBe(grant1.data.id);

    const afterRev = await adapter.getWalletByOwner('usr_fc_01');
    expect(afterRev?.available_balance).toBe(0);
  });

  it('recupera resposta perdida após commit no Financial Core via Idempotency-Key sem duplicar crédito', async () => {
    const wallet = await adapter.getOrCreatePlayerWallet({
      ownerId: 'usr_fc_lost',
      idempotencyKey: 'w_usr_fc_lost'
    });

    mock.faults.failNextGrantAfterCommit = true;
    const recovered = await adapter.grantCredits({
      walletId: wallet.id,
      amount: 3200,
      referenceId: 'pay_lost_01',
      idempotencyKey: 'grant_pay_lost_01'
    });

    expect(recovered.idempotentReplay).toBe(true);
    const after = await adapter.getWalletByOwner('usr_fc_lost');
    expect(after?.available_balance).toBe(3200);
  });

  it('rejeita JSON corrompido, trata 403/404 e reporta readiness honesto', async () => {
    mock.faults.corruptNextResponse = true;
    await expect(adapter.getWalletByOwner('usr_any')).rejects.toBeInstanceOf(
      FinancialCoreInvalidResponseError
    );

    expect(await adapter.getWalletByOwner('usr_inexistente_404')).toBeNull();

    const clientOnlyAdapter = new HttpFinancialCoreAdapter(
      loadFinancialCoreConfig({
        FINANCIAL_CORE_BASE_URL: mock.baseUrl,
        FINANCIAL_CORE_API_KEY: mock.clientKey
      })
    );
    await expect(
      clientOnlyAdapter.grantCredits({
        walletId: '00000000-0000-4000-8000-000000000001',
        amount: 100,
        referenceId: 'pay_unauth',
        idempotencyKey: 'k_unauth'
      })
    ).rejects.toBeInstanceOf(FinancialCoreError);

    mock.faults.readyPostgresDown = true;
    const down = await adapter.probeReadiness();
    expect(down.reachable).toBe(true);
    expect(down.ready).toBe(false);

    mock.faults.readyPostgresDown = false;
    const up = await adapter.probeReadiness();
    expect(up.reachable).toBe(true);
    expect(up.ready).toBe(true);
  });
});
