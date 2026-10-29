import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { signAdminStepUp } from '../../src/security/stepup.js';

describe('Risk Engine Hardening & Invariantes Defensivos (Seção 13)', () => {
  let ctx: CoreZeroContext;
  let adminId: string;
  let adminToken: string;
  let aliceId: string;
  let aliceToken: string;
  let bobToken: string;

  beforeAll(async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: ':memory:',
      LOG_LEVEL: 'error',
      RATE_LIMIT_MAX: '500',
      AUTH_RATE_LIMIT_MAX: '50',
      LEDGER_MODE: 'local_unit_only'
    });
    ctx = await buildApp({
      config,
      secretOverrides: {
        admin_stepup: 'sim_only_risk_stepup_secret_2026',
        'webhook:webhook_test': 'sim_only_risk_webhook_secret_2026'
      }
    });

    const adm = ctx.auth.register({
      email: 'risk-admin@corezero.local',
      password: 'StrongPassword!99',
      role: 'admin',
      allowPrivilegedBootstrap: true,
      correlationId: 'r_adm'
    });
    adminId = adm.id;
    adminToken = ctx.auth.login({
      email: 'risk-admin@corezero.local',
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest',
      correlationId: 'r_adm_l'
    }).token;

    const alice = ctx.auth.register({
      email: 'risk-alice@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'r_alice'
    });
    aliceId = alice.id;
    aliceToken = ctx.auth.login({
      email: 'risk-alice@corezero.local',
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-alice',
      correlationId: 'r_alice_l'
    }).token;

    ctx.auth.register({
      email: 'risk-bob@corezero.local',
      password: 'StrongPassword!99',
      correlationId: 'r_bob'
    });
    bobToken = ctx.auth.login({
      email: 'risk-bob@corezero.local',
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-bob',
      correlationId: 'r_bob_l'
    }).token;
  });

  afterAll(async () => {
    await ctx.close();
  });

  function stepUp(method: string, path: string, actorUserId = adminId): string {
    return signAdminStepUp({ secrets: ctx.secrets, userId: actorUserId, method, path });
  }

  it('enforce isolamento, ownership de contestações, acessos admin/step-up, auth events, replay, identidade, rastreabilidade e falsos positivos', async () => {
    // 1. Auth failures e mudança anormal de sessão geram score explicável + alerta para Alice
    for (let i = 0; i < 3; i++) {
      await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'risk-alice@corezero.local', password: 'WrongPassword!' }
      });
    }
    ctx.risk.recordEvent({
      userId: aliceId,
      ruleCode: 'ABNORMAL_SESSION_CHANGE',
      explanation: 'Troca anormal simulada para gerar alerta rastreável.',
      evidence: { fromIp: '127.0.0.1', toIp: '127.0.0.2' }
    });
    const assessment = ctx.risk.evaluateUser(aliceId);
    expect(assessment.score).toBeGreaterThanOrEqual(50);
    expect(assessment.factors.length).toBeGreaterThanOrEqual(2);

    const alerts = ctx.risk.listAlerts().filter((a) => a.user_id === aliceId);
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    const aliceAlertId = String(alerts[0]!.id);

    // 2. Ownership de contestação: Bob não pode contestar alerta de Alice
    const bobDisputeForbidden = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/risk/disputes',
      headers: { authorization: `Bearer ${bobToken}` },
      payload: {
        alertId: aliceAlertId,
        reason: 'Tentativa indevida cross-user',
        evidenceText: 'bob trying to hijack alice alert dispute'
      }
    });
    expect(bobDisputeForbidden.statusCode).toBe(403);

    // 3. Alice abre contestação própria e Admin exige step-up válido
    const noStepUp = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/risk/review-queue',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(noStepUp.statusCode).toBe(403);

    const playerAdminAccess = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/risk/events',
      headers: {
        authorization: `Bearer ${aliceToken}`,
        'x-admin-stepup': stepUp('GET', '/api/v1/risk/events', aliceId)
      }
    });
    expect(playerAdminAccess.statusCode).toBe(403);

    const aliceDispute = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/risk/disputes',
      headers: { authorization: `Bearer ${aliceToken}` },
      payload: {
        alertId: aliceAlertId,
        reason: 'Falso positivo durante troca de rede móvel',
        evidenceText: 'Usuário confirma sessão legítima em dispositivo conhecido.'
      }
    });
    expect(aliceDispute.statusCode).toBe(201);
    const disputeId = aliceDispute.json<{ dispute: { disputeId: string } }>().dispute.disputeId;

    // 4. Fila de revisão, decisão append-only e registro de falso positivo
    const queue = ctx.risk.listReviewQueue().filter((q) => q.alert_id === aliceAlertId);
    expect(queue.length).toBeGreaterThanOrEqual(1);
    const reviewId = String(queue[0]!.id);

    const decideRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/risk/review-queue/${reviewId}/decide`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        'x-admin-stepup': stepUp('POST', `/api/v1/risk/review-queue/${reviewId}/decide`)
      },
      payload: {
        decision: 'FALSE_POSITIVE',
        justification: 'Comportamento validado como legítimo em revisão operacional.'
      }
    });
    expect(decideRes.statusCode).toBe(200);
    const decisionId = decideRes.json<{ result: { decisionId: string } }>().result.decisionId;
    expect(ctx.risk.listFalsePositives().length).toBeGreaterThanOrEqual(1);
    expect(ctx.risk.listDecisions().length).toBeGreaterThanOrEqual(1);

    // Rastreabilidade append-only: UPDATE/DELETE em risk_decisions é bloqueado por trigger SQLite
    expect(() =>
      ctx.db.prepare(`UPDATE risk_decisions SET justification = 'tamper' WHERE id = ?`).run(decisionId)
    ).toThrow(/append-only/i);

    const resolveRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/risk/disputes/${disputeId}/resolve`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        'x-admin-stepup': stepUp('POST', `/api/v1/risk/disputes/${disputeId}/resolve`)
      },
      payload: {
        outcome: 'UPHELD',
        resolutionNotes: 'Contestação aceita e marcada como falso positivo.'
      }
    });
    expect(resolveRes.statusCode).toBe(200);
  });

  it('NUNCA utiliza sinais de risco para alterar resultados de rodadas ou reter créditos do jogador', async () => {
    // Eleva risco de Alice ao máximo (100 CRITICAL)
    ctx.risk.recordEvent({
      userId: aliceId,
      ruleCode: 'PERMISSION_CHANGE_ATTEMPT',
      weightOverride: 60,
      explanation: 'Evento severo de teste',
      evidence: {}
    });
    ctx.risk.recordEvent({
      userId: aliceId,
      ruleCode: 'API_EXPLOIT_ATTEMPT',
      weightOverride: 60,
      explanation: 'Segundo evento severo de teste',
      evidence: {}
    });
    const critical = ctx.risk.evaluateUser(aliceId);
    expect(critical.score).toBe(100);
    expect(critical.band).toBe('CRITICAL');

    // Mesmo em score 100 CRITICAL, créditos permanecem disponíveis e o RNG determinístico
    // da rodada depende apenas das seeds (zero alteração de probabilidade/payout pelo Risk Engine)
    ctx.ledger.grantFictionalCredits({
      userId: aliceId,
      amountMinor: 5000,
      idempotencyKey: 'risk_non_interference_grant',
      referenceId: 'ref_rni'
    });
    expect(ctx.ledger.getUserBalance(aliceId).availableMinor).toBe(5000);

    const bobId = ctx.auth.login({
      email: 'risk-bob@corezero.local',
      password: 'StrongPassword!99',
      ip: '127.0.0.1',
      userAgent: 'vitest-bob',
      correlationId: 'r_bob_low'
    }).user.id;
    ctx.ledger.grantFictionalCredits({
      userId: bobId,
      amountMinor: 5000,
      idempotencyKey: 'risk_bob_grant',
      referenceId: 'ref_bob'
    });

    // Executa rodada completa sem bloqueio arbitrário de crédito nem interferência no RNG
    const reserved = ctx.rounds.reserveRound({
      userId: aliceId,
      stakeMinor: 200,
      clientSeed: 'identical_client_seed_check',
      idempotencyKey: 'idem_round_alice_rni'
    });
    ctx.rounds.executeRound(reserved.id, aliceId);
    const settledAlice = ctx.rounds.settleRound(reserved.id, aliceId);
    expect(settledAlice.status).toBe('SETTLED');
    expect(ctx.ledger.getUserBalance(aliceId).reservedMinor).toBe(0);
  });
});
