import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/core/auth.js';
import { LedgerService } from '../../src/core/ledger.js';
import { RoundsService } from '../../src/core/rounds.js';
import { openDatabase } from '../../src/db/client.js';
import { RiskEngine } from '../../src/risk/engine.js';
import { RISK_RULES, type RiskRuleCode } from '../../src/risk/rules.js';
import { SecretsManager } from '../../src/security/secrets.js';

describe('Risk Engine Explicável & Não-Interferência', () => {
  it('cobre todas as 9 regras defensivas, gera score explicável, revisão, contestação e falso positivo', () => {
    const db = openDatabase(':memory:');
    try {
      const secrets = new SecretsManager({ db });
      const auth = new AuthService(db, secrets);
      const risk = new RiskEngine(db);

      const user = auth.register({
        email: 'risk-user@core-zero.local',
        password: 'StrongSimPassword!2026',
        correlationId: 'test_risk_user'
      });
      const analyst = auth.register({
        email: 'analyst@core-zero.local',
        password: 'StrongSimPassword!2026',
        role: 'analyst',
        allowPrivilegedBootstrap: true,
        correlationId: 'test_risk_analyst'
      });

      const allRules = Object.keys(RISK_RULES) as RiskRuleCode[];
      expect(allRules).toHaveLength(9);

      let lastAlertId: string | null = null;
      for (const ruleCode of allRules) {
        const res = risk.recordEvent({
          userId: user.id,
          ip: '127.0.0.1',
          ruleCode
        });
        if (res.alertId) lastAlertId = res.alertId;
      }

      const assessment = risk.evaluateUser(user.id);
      expect(assessment.score).toBe(100);
      expect(assessment.band).toBe('CRITICAL');
      expect(assessment.factors.length).toBe(9);
      expect(assessment.explanationSummary.length).toBeGreaterThan(20);

      const queue = risk.listReviewQueue('PENDING');
      expect(queue.length).toBeGreaterThan(0);
      const firstReviewId = String(queue[0]!.id);

      const dec = risk.recordReviewDecision({
        reviewId: firstReviewId,
        decidedByUserId: analyst.id,
        decision: 'FALSE_POSITIVE',
        justification: 'Falso positivo confirmado em simulação controlada'
      });
      expect(dec.falsePositiveId).toBeTruthy();
      expect(risk.listDecisions(firstReviewId).length).toBe(1);
      expect(risk.listFalsePositives().length).toBe(1);

      // Contestação pelo usuário e resolução
      const dispute = risk.openDispute({
        userId: user.id,
        alertId: lastAlertId ?? undefined,
        reason: 'Uso legítimo em ambiente local',
        evidenceText: 'Logs de correlação comprovam sessão única'
      });
      const resolved = risk.resolveDispute({
        disputeId: dispute.disputeId,
        resolvedByUserId: analyst.id,
        outcome: 'UPHELD',
        resolutionNotes: 'Contestação deferida após revisão'
      });
      expect(resolved.status).toBe('UPHELD');
      expect(risk.listFalsePositives().length).toBe(2);
    } finally {
      db.close();
    }
  });

  it('nunca modifica resultado de rodadas nem retém créditos arbitrariamente', () => {
    const roundsSource = readFileSync(resolve('src/core/rounds.ts'), 'utf8');
    expect(roundsSource).not.toMatch(/import\s+.*risk/i);

    const db = openDatabase(':memory:');
    try {
      const secrets = new SecretsManager({ db });
      const auth = new AuthService(db, secrets);
      const ledger = new LedgerService(db);
      const rounds = new RoundsService(db, ledger);
      const risk = new RiskEngine(db);

      const user = auth.register({
        email: 'fair@core-zero.local',
        password: 'StrongSimPassword!2026',
        correlationId: 'test_fair'
      });
      ledger.grantFictionalCredits({
        userId: user.id,
        amountMinor: 10000,
        idempotencyKey: 'fair_grant',
        referenceId: 'pay_fair'
      });

      // Mesmo com score CRITICAL no RiskEngine, rodada executa normalmente e sem retenção arbitrária
      risk.recordEvent({ userId: user.id, ruleCode: 'API_EXPLOIT_ATTEMPT' });
      risk.recordEvent({ userId: user.id, ruleCode: 'PERMISSION_CHANGE_ATTEMPT' });
      expect(risk.evaluateUser(user.id).band).toBe('CRITICAL');

      const rnd = rounds.reserveRound({
        userId: user.id,
        stakeMinor: 2000,
        clientSeed: 'seed_deterministica',
        idempotencyKey: 'fair_round_1'
      });
      rounds.executeRound(rnd.id, user.id);
      const settled = rounds.settleRound(rnd.id, user.id);
      expect(settled.status).toBe('SETTLED');
      expect(ledger.getUserBalance(user.id).reservedMinor).toBe(0);
    } finally {
      db.close();
    }
  });
});
