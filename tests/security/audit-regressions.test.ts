import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { IdempotencyConflictError } from '../../src/core/ledger.js';
import { loadConfig } from '../../src/security/config.js';
import { signAdminStepUp } from '../../src/security/stepup.js';

describe('Independent PR Audit Regressions (AUD-003..009, AUD-013, AUD-015)', () => {
  it('AUD-003: bloqueia colisão cross-user e payload conflitante por idempotency_key (payments, ledger, rounds)', async () => {
    const ctx = await buildApp({ dbPath: ':memory:' });
    const baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });
    try {
      const registerAndLogin = async (email: string) => {
        await fetch(`${baseUrl}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password: 'StrongAuditPassword!2026' })
        });
        const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password: 'StrongAuditPassword!2026' })
        });
        return (await loginRes.json()) as { token: string; user: { id: string } };
      };

      const userA = await registerAndLogin('aud003-a@core-zero.local');
      const userB = await registerAndLogin('aud003-b@core-zero.local');

      // User A cria intent com chave shared_key
      const createA = await fetch(`${baseUrl}/api/v1/payments/intents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${userA.token}` },
        body: JSON.stringify({
          provider: 'mock',
          amountMinor: 5000,
          currency: 'FCT',
          idempotencyKey: 'shared_key_cross_user',
          simulationMode: 'immediate_confirm'
        })
      });
      expect(createA.status).toBe(201);

      // User B tenta reutilizar a mesma idempotencyKey -> 409 sem vazar dados do User A
      const createB = await fetch(`${baseUrl}/api/v1/payments/intents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${userB.token}` },
        body: JSON.stringify({
          provider: 'mock',
          amountMinor: 5000,
          currency: 'FCT',
          idempotencyKey: 'shared_key_cross_user',
          simulationMode: 'immediate_confirm'
        })
      });
      expect(createB.status).toBe(409);
      const bodyB = (await createB.json()) as { error: string; operation?: unknown };
      expect(bodyB.error).toBe('IDEMPOTENCY_CONFLICT');
      expect(bodyB.operation).toBeUndefined();

      // Conflito de valor no ledger.postTransaction direto lança IdempotencyConflictError
      expect(() =>
        ctx.ledger.grantFictionalCredits({
          userId: userB.user.id,
          amountMinor: 1000,
          idempotencyKey: 'ledger_key_conflict',
          referenceId: 'ref1'
        })
      ).not.toThrow();
      expect(() =>
        ctx.ledger.grantFictionalCredits({
          userId: userB.user.id,
          amountMinor: 9999,
          idempotencyKey: 'ledger_key_conflict',
          referenceId: 'ref1'
        })
      ).toThrow(IdempotencyConflictError);

      // Mesma idempotencyKey de rodada em usuários distintos é isolada por userId
      ctx.ledger.grantFictionalCredits({
        userId: userB.user.id,
        amountMinor: 5000,
        idempotencyKey: 'seed_user_b',
        referenceId: 'seed_b'
      });
      const rndA = await fetch(`${baseUrl}/api/v1/rounds/reserve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${userA.token}` },
        body: JSON.stringify({
          stakeMinor: 1000,
          clientSeed: 'seed_a_01',
          idempotencyKey: 'same_round_key'
        })
      });
      const rndB = await fetch(`${baseUrl}/api/v1/rounds/reserve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${userB.token}` },
        body: JSON.stringify({
          stakeMinor: 1000,
          clientSeed: 'seed_b_01',
          idempotencyKey: 'same_round_key'
        })
      });
      expect(rndA.status).toBe(201);
      expect(rndB.status).toBe(201);
    } finally {
      await ctx.close();
    }
  });

  it('AUD-004 & AUD-005: detecta CREDIT_REVERSAL ausente na reconciliação e escala terminal conflitante para RECONCILIATION_REQUIRED', async () => {
    const ctx = await buildApp({ dbPath: ':memory:' });
    try {
      const user = ctx.auth.register({
        email: 'aud004@core-zero.local',
        password: 'StrongAuditPassword!2026',
        correlationId: 'aud004'
      });

      // AUD-005: Operação em estado terminal FAILED recebe webhook payment.confirmed -> escala para RECONCILIATION_REQUIRED e vai para DLQ sem crash
      const opFail = await ctx.payments.createIntent({
        userId: user.id,
        provider: 'webhook_test',
        amountMinor: 4000,
        idempotencyKey: 'aud005_term',
        correlationId: 'aud005',
        simulationMode: 'manual'
      });
      ctx.payments.transitionState({
        operationId: opFail.id,
        toState: 'FAILED',
        reason: 'declined_first',
        actor: 'test',
        correlationId: 'aud005_fail'
      });
      ctx.webhookTestProvider.setRemoteState(opFail.providerTxId, 'CONFIRMED');
      const lateConfirm = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: opFail.id,
        providerTxId: opFail.providerTxId,
        amountMinor: 4000
      });
      ctx.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: lateConfirm.rawBody,
        signatureHeader: lateConfirm.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'aud005_req'
      });
      await ctx.webhookWorker.drain();
      expect(ctx.payments.getOperation(opFail.id).state).toBe('RECONCILIATION_REQUIRED');
      expect(ctx.webhookWorker.listDlq('OPEN').some((d) => d.event_id === lateConfirm.eventId)).toBe(true);

      // AUD-004: Operação marcada REVERSED manualmente sem CREDIT_REVERSAL no ledger deve acusar MISSING_LEDGER_ENTRY
      const opRev = await ctx.payments.createIntent({
        userId: user.id,
        provider: 'mock',
        amountMinor: 3000,
        idempotencyKey: 'aud004_rev',
        correlationId: 'aud004_rev',
        simulationMode: 'immediate_confirm'
      });
      await ctx.mockProvider.reversePayment(opRev.providerTxId, 'manual_provider_rev');
      ctx.payments.transitionState({
        operationId: opRev.id,
        toState: 'REVERSED',
        reason: 'simulated_orphan_reversal_without_ledger',
        actor: 'test',
        correlationId: 'aud004_orphan'
      });
      const recon = await ctx.reconciliation.run('aud004_run');
      expect(
        recon.findings.some(
          (f) =>
            f.operationId === opRev.id &&
            f.findingType === 'MISSING_LEDGER_ENTRY' &&
            f.details.missing === 'CREDIT_REVERSAL'
        )
      ).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  it('AUD-007 & AUD-008 & AUD-013 & AUD-015: bloqueia path traversal em backup, BOLA em disputa, concorrência no worker e segregação de rate-limit em webhooks', async () => {
    const ctx = await buildApp({
      dbPath: ':memory:',
      config: loadConfig({
        HOST: '127.0.0.1',
        PORT: '0',
        RATE_LIMIT_MAX: '500',
        WEBHOOK_RATE_LIMIT_MAX: '10',
        RATE_LIMIT_WINDOW_MS: '60000'
      })
    });
    const baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });
    try {
      const admin = ctx.auth.register({
        email: 'aud007-admin@core-zero.local',
        password: 'AdminAuditPassword!2026',
        role: 'admin',
        allowPrivilegedBootstrap: true,
        correlationId: 'aud007_adm'
      });
      const adminLogin = (await (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'aud007-admin@core-zero.local',
            password: 'AdminAuditPassword!2026'
          })
        })
      ).json()) as { token: string };

      // AUD-007: Path traversal no backup deve ser rejeitado com 400
      const bkpPath = '/api/v1/admin/backup';
      const traversalRes = await fetch(`${baseUrl}${bkpPath}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${adminLogin.token}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: admin.id,
            method: 'POST',
            path: bkpPath
          })
        },
        body: JSON.stringify({ destPath: '../../etc/evil.sqlite' })
      });
      expect(traversalRes.status).toBe(400);

      // AUD-008: Usuário B não pode abrir contestação referenciando alertId do Usuário A -> 403
      const userA = ctx.auth.register({
        email: 'aud008-a@core-zero.local',
        password: 'PlayerAuditPassword!2026',
        correlationId: 'aud008_a'
      });
      const userB = ctx.auth.register({
        email: 'aud008-b@core-zero.local',
        password: 'PlayerAuditPassword!2026',
        correlationId: 'aud008_b'
      });
      const loginB = (await (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'aud008-b@core-zero.local',
            password: 'PlayerAuditPassword!2026'
          })
        })
      ).json()) as { token: string };

      const alertA = ctx.risk.recordEvent({
        userId: userA.id,
        ruleCode: 'MULTIPLE_AUTH_FAILURES'
      });
      // Força um alerta de alta severidade para ter alertId garantido
      const highAlert = ctx.risk.recordEvent({
        userId: userA.id,
        ruleCode: 'PERMISSION_CHANGE_ATTEMPT'
      });
      const targetAlertId = highAlert.alertId ?? alertA.alertId!;
      expect(targetAlertId).toBeTruthy();

      const bolaDispute = await fetch(`${baseUrl}/api/v1/risk/disputes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${loginB.token}` },
        body: JSON.stringify({
          alertId: targetAlertId,
          reason: 'Tentando contestar alerta alheio',
          evidenceText: 'Evidência forjada de terceiro'
        })
      });
      expect(bolaDispute.status).toBe(403);
      expect(userB.id).not.toBe(userA.id);

      // AUD-013: Chamadas concorrentes a processNextBatch() processam o mesmo job apenas 1 vez
      const opConc = await ctx.payments.createIntent({
        userId: userA.id,
        provider: 'webhook_test',
        amountMinor: 2500,
        idempotencyKey: 'aud013_conc',
        correlationId: 'aud013',
        simulationMode: 'manual'
      });
      const envConc = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: opConc.id,
        providerTxId: opConc.providerTxId,
        amountMinor: 2500
      });
      ctx.webhookProcessor.ingest({
        provider: 'webhook_test',
        rawBody: envConc.rawBody,
        signatureHeader: envConc.signatureHeader,
        sourceIp: '127.0.0.1',
        requestId: 'aud013_req'
      });
      const [c1, c2] = await Promise.all([
        ctx.webhookWorker.processNextBatch(10),
        ctx.webhookWorker.processNextBatch(10)
      ]);
      expect(c1 + c2).toBe(1);

      // AUD-015: Webhooks inválidos saturando bucket 'unsigned' não bloqueiam bucket 'signed'
      for (let i = 0; i < 12; i++) {
        await fetch(`${baseUrl}/api/v1/webhooks/webhook_test`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-corezero-signature': 'invalid' },
          body: Buffer.from('{"bad":true}')
        });
      }
      const validOp = await ctx.payments.createIntent({
        userId: userA.id,
        provider: 'webhook_test',
        amountMinor: 1000,
        idempotencyKey: 'aud015_valid_case',
        correlationId: 'aud015',
        simulationMode: 'manual'
      });
      const validEnv = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: validOp.id,
        providerTxId: validOp.providerTxId,
        amountMinor: 1000
      });
      const validRes = await fetch(`${baseUrl}/api/v1/webhooks/webhook_test`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-corezero-signature': validEnv.signatureHeader,
          'x-event-id': validEnv.eventId
        },
        body: new Uint8Array(validEnv.rawBody)
      });
      expect(validRes.status).toBe(202);
    } finally {
      await ctx.close();
    }
  });
});
