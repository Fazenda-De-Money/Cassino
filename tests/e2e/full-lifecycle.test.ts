import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { signAdminStepUp } from '../../src/security/stepup.js';

describe('E2E: Fluxo Integrado das 4 Missões via HTTP Loopback', () => {
  it('executa ciclo completo de usuário, pagamento, rodada, duplicidade, falha/DLQ/replay e reconciliação final', async () => {
    const ctx = await buildApp({ dbPath: ':memory:' });
    const baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });

    try {
      // Bootstrap admin para replay de DLQ e reconciliação administrativa
      const adminUser = ctx.auth.register({
        email: 'e2e-admin@core-zero.local',
        password: 'AdminStrongPassword!2026',
        role: 'admin',
        allowPrivilegedBootstrap: true,
        correlationId: 'e2e_admin'
      });
      const adminLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'e2e-admin@core-zero.local',
          password: 'AdminStrongPassword!2026'
        })
      });
      expect(adminLoginRes.status).toBe(200);
      const adminLogin = (await adminLoginRes.json()) as { token: string };

      // 1. Criação de usuário + login
      const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'e2e-player@core-zero.local',
          password: 'PlayerStrongPassword!2026'
        })
      });
      expect(regRes.status).toBe(201);

      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'e2e-player@core-zero.local',
          password: 'PlayerStrongPassword!2026'
        })
      });
      expect(loginRes.status).toBe(200);
      const { token } = (await loginRes.json()) as { token: string };

      // 2. Criar intent e verificar que frontend NUNCA pode confirmar
      const intentRes = await fetch(`${baseUrl}/api/v1/payments/intents`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          provider: 'webhook_test',
          amountMinor: 20000,
          currency: 'FCT',
          idempotencyKey: 'e2e_intent_1',
          simulationMode: 'manual'
        })
      });
      expect(intentRes.status).toBe(201);
      const { operation: op1 } = (await intentRes.json()) as {
        operation: { id: string; providerTxId: string };
      };

      const forgedConfirmRes = await fetch(
        `${baseUrl}/api/v1/payments/intents/${op1.id}/confirm-client`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` }
        }
      );
      expect(forgedConfirmRes.status).toBe(403);

      // 3. Concessão de créditos fictícios via webhook assinado + envio de evento duplicado
      ctx.webhookTestProvider.setRemoteState(op1.providerTxId, 'CONFIRMED');
      const env1 = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: op1.id,
        providerTxId: op1.providerTxId,
        amountMinor: 20000
      });

      const wh1 = await fetch(`${baseUrl}/api/v1/webhooks/webhook_test`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-corezero-signature': env1.signatureHeader,
          'x-event-id': env1.eventId
        },
        body: new Uint8Array(env1.rawBody)
      });
      expect(wh1.status).toBe(202);

      const whDup = await fetch(`${baseUrl}/api/v1/webhooks/webhook_test`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-corezero-signature': env1.signatureHeader,
          'x-event-id': env1.eventId
        },
        body: new Uint8Array(env1.rawBody)
      });
      expect(whDup.status).toBe(200);
      expect(((await whDup.json()) as { status: string }).status).toBe('duplicate_ignored');

      await ctx.webhookWorker.drain();

      // 4. Reserva, execução e liquidação de rodada experimental
      const resRound = await fetch(`${baseUrl}/api/v1/rounds/reserve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({
          stakeMinor: 5000,
          clientSeed: 'e2e_client_seed_01',
          idempotencyKey: 'e2e_round_1'
        })
      });
      expect(resRound.status).toBe(201);
      const { round } = (await resRound.json()) as { round: { id: string } };

      const execRes = await fetch(`${baseUrl}/api/v1/rounds/${round.id}/execute`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` }
      });
      expect(execRes.status).toBe(200);

      const settleRes = await fetch(`${baseUrl}/api/v1/rounds/${round.id}/settle`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` }
      });
      expect(settleRes.status).toBe(200);
      const { round: settledRound } = (await settleRes.json()) as {
        round: { payoutMinor: number };
      };

      // 5. Consulta ao histórico contábil
      const histRes = await fetch(`${baseUrl}/api/v1/ledger/history`, {
        headers: { authorization: `Bearer ${token}` }
      });
      expect(histRes.status).toBe(200);
      const { items } = (await histRes.json()) as { items: unknown[] };
      expect(items.length).toBeGreaterThanOrEqual(3);

      // 6. Falha durante processamento -> DLQ -> recuperação via replay administrativo
      const intent2Res = await fetch(`${baseUrl}/api/v1/payments/intents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider: 'webhook_test',
          amountMinor: 3000,
          currency: 'FCT',
          idempotencyKey: 'e2e_intent_2',
          simulationMode: 'manual'
        })
      });
      const { operation: op2 } = (await intent2Res.json()) as {
        operation: { id: string; providerTxId: string };
      };

      ctx.webhookTestProvider.setRemoteState(op2.providerTxId, 'CONFIRMED');
      const failingEnv = ctx.webhookTestProvider.buildSignedEnvelope({
        eventType: 'payment.confirmed',
        operationId: op2.id,
        providerTxId: op2.providerTxId,
        amountMinor: 3000,
        simulateTransientWorkerError: true
      });
      const whFail = await fetch(`${baseUrl}/api/v1/webhooks/webhook_test`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-corezero-signature': failingEnv.signatureHeader,
          'x-event-id': failingEnv.eventId
        },
        body: new Uint8Array(failingEnv.rawBody)
      });
      expect(whFail.status).toBe(202);
      await ctx.webhookWorker.drain();

      const dlqPath = '/api/v1/admin/dlq';
      const dlqListRes = await fetch(`${baseUrl}${dlqPath}`, {
        headers: {
          authorization: `Bearer ${adminLogin.token}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: adminUser.id,
            method: 'GET',
            path: dlqPath
          })
        }
      });
      expect(dlqListRes.status).toBe(200);
      const { items: dlqItems } = (await dlqListRes.json()) as { items: { id: string; event_id: string }[] };
      const dlqTarget = dlqItems.find((d) => d.event_id === failingEnv.eventId);
      expect(dlqTarget).toBeDefined();

      const replayPath = `/api/v1/admin/dlq/${dlqTarget!.id}/replay`;
      const replayRes = await fetch(`${baseUrl}${replayPath}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminLogin.token}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: adminUser.id,
            method: 'POST',
            path: replayPath
          })
        }
      });
      expect(replayRes.status).toBe(200);

      // 7. Reconciliação final e verificação de saldo esperado
      const reconPath = '/api/v1/admin/reconciliation/run';
      const reconRes = await fetch(`${baseUrl}${reconPath}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminLogin.token}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: adminUser.id,
            method: 'POST',
            path: reconPath
          })
        }
      });
      expect(reconRes.status).toBe(200);
      const { report } = (await reconRes.json()) as {
        report: { unexplainedDivergences: number; ledgerInvariantsOk: boolean };
      };
      expect(report.unexplainedDivergences).toBe(0);
      expect(report.ledgerInvariantsOk).toBe(true);

      const balRes = await fetch(`${baseUrl}/api/v1/ledger/balance`, {
        headers: { authorization: `Bearer ${token}` }
      });
      const bal = (await balRes.json()) as { availableMinor: number; reservedMinor: number };
      expect(bal.reservedMinor).toBe(0);
      expect(bal.availableMinor).toBe(20000 - 5000 + settledRound.payoutMinor + 3000);
    } finally {
      await ctx.close();
    }
  });
});
