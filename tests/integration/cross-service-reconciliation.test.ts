import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('Reconciliação Distribuída Cruzada (9 Cenários de Falha)', () => {
  const mock = new FinancialCoreMockServer();
  let tmpDir: string;
  let dbPath: string;
  const webhookSecret = 'sim_only_cross_recon_secret_2026';

  beforeAll(async () => {
    await mock.start();
    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-cross-recon-'));
    dbPath = join(tmpDir, 'recon.sqlite');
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
        session_pepper: 'sim_only_recon_pepper_2026'
      }
    };
  }

  async function freshApp(): Promise<CoreZeroContext> {
    rmSync(dbPath, { force: true });
    return buildApp(makeAppOpts());
  }

  it('1. Operação confirmada no provedor/Financial Core sem confirmação local auto-reconcilia sem duplicar crédito', async () => {
    const ctx = await freshApp();
    try {
      const user = ctx.auth.register({
        email: 'recon1@corezero.local',
        password: 'StrongPassword!99',
        correlationId: 'c1'
      });
      const op = await ctx.payments.createIntent({
        userId: user.id,
        provider: 'synthetic_bank',
        amountMinor: 1100,
        idempotencyKey: 'recon_c1',
        correlationId: 'c1',
        simulationMode: 'delayed_confirm'
      });
      ctx.syntheticBankProvider.advanceToProcessing(op.providerTxId);
      ctx.syntheticBankProvider.settleSyntheticTransfer(op.providerTxId);

      const report = await ctx.reconciliation.run('recon_1');
      expect(report.ledgerMode).toBe('financial_core');
      expect(report.autoReconciled).toBeGreaterThanOrEqual(1);
      expect(ctx.payments.getOperation(op.id).state).toBe('CONFIRMED');
      expect(ctx.payments.getOperation(op.id).financialCoreTxId).toBeTruthy();
    } finally {
      await ctx.close();
    }
  });

  it('2. Evento duplicado após reinicialização e 3. Reversão duplicada (CREDIT_REVERSAL)', async () => {
    const ctx1 = await freshApp();
    const user = ctx1.auth.register({
      email: 'recon2@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'c2'
    });
    const op = await ctx1.payments.createIntent({
      userId: user.id,
      provider: 'webhook_test',
      amountMinor: 1400,
      idempotencyKey: 'recon_c2',
      correlationId: 'c2',
      simulationMode: 'delayed_confirm'
    });

    const confEnv = ctx1.webhookTestProvider.buildSignedEnvelope({
      eventId: 'evt_recon_conf_2',
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 1400
    });
    ctx1.webhookProcessor.ingest({
      provider: 'webhook_test',
      rawBody: confEnv.rawBody,
      signatureHeader: confEnv.signatureHeader,
      sourceIp: '127.0.0.1',
      requestId: 'r_c2'
    });
    await ctx1.webhookWorker.drain();
    await ctx1.close();

    // Reinicia do disco
    const ctx2 = await buildApp(makeAppOpts());
    try {
      const rev1 = ctx2.webhookTestProvider.buildSignedEnvelope({
        eventId: 'evt_recon_rev_1',
        eventType: 'payment.reversed',
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 1400
      });
      const rev2 = ctx2.webhookTestProvider.buildSignedEnvelope({
        eventId: 'evt_recon_rev_2',
        eventType: 'payment.reversed',
        operationId: op.id,
        providerTxId: op.providerTxId,
        amountMinor: 1400
      });
      ctx2.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: rev1.rawBody,
        signatureHeader: rev1.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'r_rev1'
      });
      ctx2.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: rev2.rawBody,
        signatureHeader: rev2.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'r_rev2'
      });
      await ctx2.webhookWorker.drain();
      expect(ctx2.payments.getOperation(op.id).state).toBe('REVERSED');

      const report = await ctx2.reconciliation.run('recon_2_3');
      expect(report.findings.some((f) => f.findingType === 'DUPLICATE_REVERSAL_DETECTED')).toBe(true);
    } finally {
      await ctx2.close();
    }
  });

  it('4. Resposta inválida, 5. Falha pós-processamento, 6. Indisponibilidade temporária, 7. ID inexistente, 8. Valor divergente e 9. Proprietário divergente', async () => {
    const ctx = await freshApp();
    try {
      const userA = ctx.auth.register({
        email: 'reconA@corezero.local',
        password: 'StrongPassword!99',
        correlationId: 'cA'
      });
      const userB = ctx.auth.register({
        email: 'reconB@corezero.local',
        password: 'StrongPassword!99',
        correlationId: 'cB'
      });

      const opInvalidResp = await ctx.payments.createIntent({
        userId: userA.id,
        provider: 'mock',
        amountMinor: 500,
        idempotencyKey: 'recon_c4',
        correlationId: 'c4',
        simulationMode: 'immediate_confirm'
      });

      const opMissingId = await ctx.payments.createIntent({
        userId: userA.id,
        provider: 'mock',
        amountMinor: 600,
        idempotencyKey: 'recon_c7',
        correlationId: 'c7',
        simulationMode: 'immediate_confirm'
      });

      const opAmountDiff = await ctx.payments.createIntent({
        userId: userA.id,
        provider: 'mock',
        amountMinor: 700,
        idempotencyKey: 'recon_c8',
        correlationId: 'c8',
        simulationMode: 'immediate_confirm'
      });

      // Cenário 5: falha após processamento no Financial Core (commit remoto, operação local ainda PENDING)
      const opPostFail = await ctx.payments.createIntent({
        userId: userB.id,
        provider: 'webhook_test',
        amountMinor: 850,
        idempotencyKey: 'recon_c5',
        correlationId: 'c5',
        simulationMode: 'delayed_confirm'
      });
      await ctx.payments.financialCoreClient!.getOrCreatePlayerWallet({
        ownerId: userB.id,
        currency: 'FCRED',
        idempotencyKey: `t04:wallet:${userB.id}:FCRED`
      });
      const walletB = await ctx.payments.financialCoreClient!.getWalletByOwner(userB.id, 'FCRED');
      await ctx.payments.financialCoreClient!.grantCredits({
        walletId: walletB!.id,
        amount: 850,
        referenceId: opPostFail.id,
        idempotencyKey: `t04:grant:${opPostFail.id}`
      });

      const reportPostFail = await ctx.reconciliation.run('recon_5');
      expect(
        reportPostFail.findings.some(
          (f) => f.operationId === opPostFail.id && f.findingType === 'MISSED_WEBHOOK_AUTO_RECONCILED'
        )
      ).toBe(true);
      expect(ctx.payments.getOperation(opPostFail.id).state).toBe('CONFIRMED');

      // Cenário 4, 7 e 8: próxima resposta corrompida, ID inexistente e valor divergente
      mock.faults.corruptNextResponse = true;
      mock.deleteTransactionForTest(opMissingId.financialCoreTxId!);
      mock.tamperTransactionAmount(opAmountDiff.financialCoreTxId!, 9999);

      const report1 = await ctx.reconciliation.run('recon_4_7_8');
      expect(report1.findings.some((f) => f.findingType === 'FINANCIAL_CORE_INVALID_RESPONSE')).toBe(true);
      expect(report1.findings.some((f) => f.findingType === 'FINANCIAL_CORE_TX_MISSING')).toBe(true);
      expect(report1.findings.some((f) => f.findingType === 'FINANCIAL_CORE_AMOUNT_MISMATCH')).toBe(true);
      expect(ctx.payments.getOperation(opMissingId.id).state).toBe('RECONCILIATION_REQUIRED');
      expect(ctx.payments.getOperation(opAmountDiff.id).state).toBe('RECONCILIATION_REQUIRED');
      expect(opInvalidResp.id).toBeTruthy();

      // Cenário 6: indisponibilidade temporária do Financial Core
      mock.faults.nextStatusOverride = {
        pathPrefix: '/v1/transactions',
        status: 503,
        code: 'fc_unavailable',
        error: 'temporarily down'
      };
      const reportUnavail = await ctx.reconciliation.run('recon_6');
      expect(reportUnavail.findings.some((f) => f.findingType === 'FINANCIAL_CORE_UNAVAILABLE')).toBe(
        true
      );

      // Cenário 9: divergência de proprietário (owner_id)
      const opOwnerDiv = await ctx.payments.createIntent({
        userId: userB.id,
        provider: 'mock',
        amountMinor: 300,
        idempotencyKey: 'recon_c9',
        correlationId: 'c9',
        simulationMode: 'immediate_confirm'
      });
      mock.tamperWalletOwner(opOwnerDiv.financialCoreWalletId!, 'usr_impostor');

      const reportOwner = await ctx.reconciliation.run('recon_9');
      expect(reportOwner.findings.some((f) => f.findingType === 'FINANCIAL_CORE_OWNER_MISMATCH')).toBe(
        true
      );
      expect(ctx.payments.getOperation(opOwnerDiv.id).state).toBe('RECONCILIATION_REQUIRED');

      // Garante que reconciliação NUNCA altera saldo local por sobrescrita
      expect(ctx.ledger.getUserBalance(userA.id).availableMinor).toBe(0);
      expect(ctx.ledger.getUserBalance(userB.id).availableMinor).toBe(0);
    } finally {
      await ctx.close();
    }
  });
});
