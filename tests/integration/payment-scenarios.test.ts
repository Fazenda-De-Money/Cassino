import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { verifyLedgerInvariants } from '../../src/core/ledger.js';
import { loadPaymentScenarioFixtures } from '../../src/payments/scenarios.js';

describe('Integration: 11 Cenários Reproduzíveis de Pagamento, Webhooks, DLQ e Reconciliação', () => {
  it('executa todos os 11 cenários das fixtures com consistência contábil', async () => {
    const fixtures = loadPaymentScenarioFixtures();
    expect(fixtures.length).toBe(11);

    const ctx = await buildApp({ dbPath: ':memory:' });
    try {
      const admin = ctx.auth.register({
        email: 'admin-scen@core-zero.local',
        password: 'StrongSimPassword!2026',
        role: 'admin',
        allowPrivilegedBootstrap: true,
        correlationId: 'scen_admin'
      });

      const user = ctx.auth.register({
        email: 'player-scen@core-zero.local',
        password: 'StrongSimPassword!2026',
        correlationId: 'scen_player'
      });

      let expectedTotalBalance = 0;

      for (const scen of fixtures) {
        const key = `fixture_${scen.id}`;

        if (scen.id === 'SCEN-01') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          expect(op.state).toBe(scen.expectedFinalState);
          expectedTotalBalance += scen.expectedCreditedMinor;
        } else if (scen.id === 'SCEN-02') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          expect(op.state).toBe('PENDING');
          ctx.syntheticBankProvider.advanceToProcessing(op.providerTxId);
          ctx.syntheticBankProvider.settleSyntheticTransfer(op.providerTxId);
          const recon = await ctx.reconciliation.run(scen.id);
          expect(recon.autoReconciled).toBe(1);
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
          expectedTotalBalance += scen.expectedCreditedMinor;
        } else if (scen.id === 'SCEN-03') {
          await expect(
            ctx.payments.createIntent({
              userId: user.id,
              provider: scen.provider,
              amountMinor: scen.amountMinor,
              idempotencyKey: key,
              correlationId: scen.id,
              simulationMode: scen.simulationMode,
              delayMs: scen.delayMs,
              timeoutMs: scen.timeoutMs,
              maxRetries: scen.maxRetries,
              baseDelayMs: 5
            })
          ).rejects.toThrow(/Timeout/);
          const ops = ctx.payments.listOperations(user.id).filter((o) => o.idempotencyKey === key);
          expect(ops[0]?.state).toBe(scen.expectedFinalState);
        } else if (scen.id === 'SCEN-04') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode,
            failAttempts: scen.failAttempts,
            maxRetries: scen.maxRetries,
            baseDelayMs: 2
          });
          expect(op.state).toBe(scen.expectedFinalState);
          expectedTotalBalance += scen.expectedCreditedMinor;
        } else if (scen.id === 'SCEN-05') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          expect(op.state).toBe(scen.expectedFinalState);
        } else if (scen.id === 'SCEN-06') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          const env = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.confirmed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor
          });
          expect(
            ctx.webhookProcessor.ingest({
              provider: 'webhook_test',
              rawBody: env.rawBody,
              signatureHeader: env.signatureHeader,
              eventIdHeader: env.eventId,
              sourceIp: '127.0.0.1',
              requestId: 'scen6_1'
            }).status
          ).toBe('accepted');
          expect(
            ctx.webhookProcessor.ingest({
              provider: 'webhook_test',
              rawBody: env.rawBody,
              signatureHeader: env.signatureHeader,
              eventIdHeader: env.eventId,
              sourceIp: '127.0.0.1',
              requestId: 'scen6_2'
            }).status
          ).toBe('duplicate_ignored');
          await ctx.webhookWorker.drain();
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
          expectedTotalBalance += scen.expectedCreditedMinor;
        } else if (scen.id === 'SCEN-07') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          const confirmedEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.confirmed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor
          });
          const processingEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.processing',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor
          });
          ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: confirmedEnv.rawBody,
            signatureHeader: confirmedEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen7_conf'
          });
          await ctx.webhookWorker.drain();
          ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: processingEnv.rawBody,
            signatureHeader: processingEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen7_proc'
          });
          await ctx.webhookWorker.drain();
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
          expectedTotalBalance += scen.expectedCreditedMinor;
        } else if (scen.id === 'SCEN-08') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          const badEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.confirmed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor,
            tamperSignature: true
          });
          const res = ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: badEnv.rawBody,
            signatureHeader: badEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen8_bad'
          });
          expect(res.status).toBe('rejected');
          if (res.status === 'rejected') {
            expect(res.statusCode).toBe(401);
          }
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
        } else if (scen.id === 'SCEN-09') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          const confEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.confirmed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor
          });
          ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: confEnv.rawBody,
            signatureHeader: confEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen9_conf'
          });
          await ctx.webhookWorker.drain();

          const revEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.reversed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.amountMinor
          });
          ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: revEnv.rawBody,
            signatureHeader: revEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen9_rev'
          });
          await ctx.webhookWorker.drain();
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
        } else if (scen.id === 'SCEN-10') {
          const op = await ctx.payments.createIntent({
            userId: user.id,
            provider: scen.provider,
            amountMinor: scen.amountMinor,
            idempotencyKey: key,
            correlationId: scen.id,
            simulationMode: scen.simulationMode
          });
          const mismatchEnv = ctx.webhookTestProvider.buildSignedEnvelope({
            eventType: 'payment.confirmed',
            operationId: op.id,
            providerTxId: op.providerTxId,
            amountMinor: scen.reportedAmountMinor ?? scen.amountMinor + 5000
          });
          ctx.webhookProcessor.ingest({
            provider: 'webhook_test',
            rawBody: mismatchEnv.rawBody,
            signatureHeader: mismatchEnv.signatureHeader,
            sourceIp: '127.0.0.1',
            requestId: 'scen10_mis'
          });
          await ctx.webhookWorker.drain();
          expect(ctx.payments.getOperation(op.id).state).toBe(scen.expectedFinalState);
        } else if (scen.id === 'SCEN-11') {
          for (let i = 0; i < 5; i++) {
            await expect(
              ctx.payments.createIntent({
                userId: user.id,
                provider: scen.provider,
                amountMinor: scen.amountMinor,
                idempotencyKey: `${key}_${i}`,
                correlationId: `${scen.id}_${i}`,
                simulationMode: scen.simulationMode,
                maxRetries: 0
              })
            ).rejects.toThrow();
          }
          expect(ctx.payments.circuitBreaker.getState('mock').state).toBe('OPEN');
        }
      }

      // Valida também DLQ + replay recuperando um evento que falhou 3x
      const dlqOp = await ctx.payments.createIntent({
        userId: user.id,
        provider: 'webhook_test',
        amountMinor: 2000,
        idempotencyKey: 'dlq_recovery_op',
        correlationId: 'dlq_rec',
        simulationMode: 'manual'
      });
      const failingEnv = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: dlqOp.id,
        providerTxId: dlqOp.providerTxId,
        amountMinor: 2000,
        simulateTransientWorkerError: true
      });
      ctx.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: failingEnv.rawBody,
        signatureHeader: failingEnv.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'dlq_ingest'
      });
      await ctx.webhookWorker.drain();

      const openDlq = ctx.webhookWorker.listDlq('OPEN');
      const targetDlq = openDlq.find((item) => item.event_id === failingEnv.eventId);
      expect(targetDlq).toBeDefined();
      ctx.webhookWorker.replayDlqItem(String(targetDlq!.id), admin.id, 'dlq_replay');
      await ctx.webhookWorker.drain();
      expect(ctx.payments.getOperation(dlqOp.id).state).toBe('CONFIRMED');
      expectedTotalBalance += 2000;

      expect(ctx.ledger.getUserBalance(user.id).availableMinor).toBe(expectedTotalBalance);
      const inv = verifyLedgerInvariants(ctx.db);
      expect(inv.ok).toBe(true);
    } finally {
      await ctx.close();
    }
  });
});
