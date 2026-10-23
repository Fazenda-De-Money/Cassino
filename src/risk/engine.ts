import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import { classifyRiskBand, RISK_RULES, type RiskBand, type RiskRuleCode } from './rules.js';

export interface RiskFactor {
  ruleCode: RiskRuleCode;
  titlePtBr: string;
  occurrences: number;
  contribution: number;
  latestExplanation: string;
}

export interface RiskAssessment {
  id: string;
  userId: string;
  score: number;
  band: RiskBand;
  factors: RiskFactor[];
  explanationSummary: string;
  createdAt: string;
}

export interface RiskEventRecord {
  id: string;
  userId: string | null;
  sessionId: string | null;
  ip: string | null;
  ruleCode: RiskRuleCode;
  weight: number;
  explanation: string;
  evidence: Record<string, unknown>;
  createdAt: string;
}

export class RiskDomainError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'RiskDomainError';
  }
}

export class RiskEngine {
  // INVARIANTE: RiskEngine nunca altera resultados de rodadas nem retém créditos arbitrariamente.
  constructor(private readonly db: SqliteDatabase) {}

  recordEvent(params: {
    userId?: string | null;
    sessionId?: string | null;
    ip?: string | null;
    ruleCode: RiskRuleCode;
    explanation?: string;
    evidence?: Record<string, unknown>;
    weightOverride?: number;
  }): {
    event: RiskEventRecord;
    assessment: RiskAssessment | null;
    alertId: string | null;
  } {
    const rule = RISK_RULES[params.ruleCode];
    const weight = params.weightOverride ?? rule.defaultWeight;
    const explanation = params.explanation ?? rule.descriptionPtBr;
    const now = new Date().toISOString();
    const eventId = `rev_${randomUUID()}`;

    return withTransaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO risk_events (id, user_id, session_id, ip, rule_code, weight, explanation, evidence_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          eventId,
          params.userId ?? null,
          params.sessionId ?? null,
          params.ip ?? null,
          params.ruleCode,
          weight,
          explanation,
          JSON.stringify(params.evidence ?? {}),
          now
        );

      let assessment: RiskAssessment | null = null;
      let alertId: string | null = null;

      if (params.userId) {
        assessment = this.evaluateUser(params.userId);
        if (assessment.score >= 50 || weight >= 30) {
          alertId = this.createAlert({
            userId: params.userId,
            assessmentId: assessment.id,
            ruleCode: params.ruleCode,
            score: Math.max(assessment.score, weight),
            message: `${rule.titlePtBr}: ${explanation}`
          });
        }
      } else if (weight >= 30) {
        alertId = this.createAlert({
          userId: null,
          assessmentId: null,
          ruleCode: params.ruleCode,
          score: Math.min(100, weight),
          message: `${rule.titlePtBr}: ${explanation}`
        });
      }

      return {
        event: {
          id: eventId,
          userId: params.userId ?? null,
          sessionId: params.sessionId ?? null,
          ip: params.ip ?? null,
          ruleCode: params.ruleCode,
          weight,
          explanation,
          evidence: params.evidence ?? {},
          createdAt: now
        },
        assessment,
        alertId
      };
    });
  }

  evaluateUser(userId: string): RiskAssessment {
    const nowMs = Date.now();
    const factors: RiskFactor[] = [];

    for (const rule of Object.values(RISK_RULES)) {
      const cutoff = new Date(nowMs - rule.windowMinutes * 60 * 1000).toISOString();
      const rows = toPlainRows<{ weight: number; explanation: string; created_at: string }>(
        this.db
          .prepare(
            `SELECT weight, explanation, created_at
             FROM risk_events
             WHERE user_id = ? AND rule_code = ? AND created_at >= ?
             ORDER BY created_at DESC`
          )
          .all(userId, rule.code, cutoff)
      );

      if (rows.length === 0) continue;
      const rawSum = rows.reduce((acc, r) => acc + r.weight, 0);
      const contribution = Math.min(rule.maxContribution, rawSum);
      factors.push({
        ruleCode: rule.code,
        titlePtBr: rule.titlePtBr,
        occurrences: rows.length,
        contribution,
        latestExplanation: rows[0]?.explanation ?? rule.descriptionPtBr
      });
    }

    factors.sort((a, b) => b.contribution - a.contribution);
    const totalScore = Math.min(
      100,
      factors.reduce((acc, f) => acc + f.contribution, 0)
    );
    const band = classifyRiskBand(totalScore);
    const explanationSummary =
      factors.length === 0
        ? 'Nenhum fator de risco ativo na janela recente.'
        : factors.map((f) => `${f.titlePtBr} (+${f.contribution}, ${f.occurrences}x)`).join('; ');

    const id = `ras_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO risk_assessments (id, user_id, score, band, factors_json, explanation_summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, userId, totalScore, band, JSON.stringify(factors), explanationSummary, now);

    return {
      id,
      userId,
      score: totalScore,
      band,
      factors,
      explanationSummary,
      createdAt: now
    };
  }

  private createAlert(params: {
    userId: string | null;
    assessmentId: string | null;
    ruleCode: RiskRuleCode;
    score: number;
    message: string;
  }): string {
    const alertId = `ral_${randomUUID()}`;
    const reviewId = `rrq_${randomUUID()}`;
    const now = new Date().toISOString();
    const severity = params.score >= 75 ? 'CRITICAL' : params.score >= 50 ? 'HIGH' : 'MEDIUM';

    this.db
      .prepare(
        `INSERT INTO risk_alerts (id, user_id, assessment_id, rule_code, severity, score, message, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
      )
      .run(
        alertId,
        params.userId,
        params.assessmentId,
        params.ruleCode,
        severity,
        params.score,
        params.message,
        now
      );

    this.db
      .prepare(
        `INSERT INTO risk_review_queue (id, alert_id, user_id, priority, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'PENDING', ?, ?)`
      )
      .run(reviewId, alertId, params.userId, severity, now, now);

    return alertId;
  }

  recordReviewDecision(params: {
    reviewId: string;
    decidedByUserId: string;
    decision: 'APPROVE_LEGITIMATE' | 'FALSE_POSITIVE' | 'ESCALATE' | 'MONITOR';
    justification: string;
  }): { decisionId: string; falsePositiveId: string | null } {
    return withTransaction(this.db, () => {
      const review = toPlainRow<{ id: string; alert_id: string }>(
        this.db.prepare(`SELECT id, alert_id FROM risk_review_queue WHERE id = ?`).get(params.reviewId)
      );
      if (!review) {
        throw new RiskDomainError(404, 'REVIEW_NOT_FOUND', `Item de revisão '${params.reviewId}' não encontrado`);
      }

      const alert = toPlainRow<{ id: string; rule_code: string }>(
        this.db.prepare(`SELECT id, rule_code FROM risk_alerts WHERE id = ?`).get(review.alert_id)
      );

      const now = new Date().toISOString();
      const decisionId = `rdc_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO risk_decisions (id, review_id, decided_by, decision, justification, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(decisionId, params.reviewId, params.decidedByUserId, params.decision, params.justification, now);

      this.db
        .prepare(`UPDATE risk_review_queue SET status = 'RESOLVED', updated_at = ? WHERE id = ?`)
        .run(now, params.reviewId);

      const alertStatus = params.decision === 'ESCALATE' ? 'ACKNOWLEDGED' : 'CLOSED';
      this.db
        .prepare(`UPDATE risk_alerts SET status = ? WHERE id = ?`)
        .run(alertStatus, review.alert_id);

      let falsePositiveId: string | null = null;
      if (params.decision === 'FALSE_POSITIVE' && alert) {
        falsePositiveId = `rfp_${randomUUID()}`;
        this.db
          .prepare(
            `INSERT INTO risk_false_positives (id, alert_id, rule_code, reported_by, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(falsePositiveId, alert.id, alert.rule_code, params.decidedByUserId, params.justification, now);
      }

      return { decisionId, falsePositiveId };
    });
  }

  openDispute(params: {
    userId: string;
    alertId?: string;
    reason: string;
    evidenceText: string;
  }): { disputeId: string; status: 'OPEN'; createdAt: string } {
    if (params.alertId) {
      const alert = toPlainRow<{ id: string; user_id: string | null }>(
        this.db.prepare(`SELECT id, user_id FROM risk_alerts WHERE id = ?`).get(params.alertId)
      );
      if (!alert) {
        throw new RiskDomainError(404, 'ALERT_NOT_FOUND', `Alerta '${params.alertId}' não encontrado`);
      }
      if (alert.user_id !== params.userId) {
        this.recordEvent({
          userId: params.userId,
          ruleCode: 'API_EXPLOIT_ATTEMPT',
          explanation: 'Tentativa bloqueada de contestar alerta de risco pertencente a terceiro.',
          evidence: { alertId: params.alertId }
        });
        throw new RiskDomainError(
          403,
          'FORBIDDEN_ALERT_DISPUTE',
          'Não é permitido contestar alerta pertencente a outro usuário'
        );
      }
    }

    const disputeId = `rds_${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO risk_disputes (id, user_id, alert_id, reason, evidence_text, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`
      )
      .run(disputeId, params.userId, params.alertId ?? null, params.reason, params.evidenceText, now);
    return { disputeId, status: 'OPEN', createdAt: now };
  }

  resolveDispute(params: {
    disputeId: string;
    resolvedByUserId: string;
    outcome: 'UPHELD' | 'REJECTED';
    resolutionNotes: string;
  }): { disputeId: string; status: 'UPHELD' | 'REJECTED'; falsePositiveId: string | null } {
    return withTransaction(this.db, () => {
      const dispute = toPlainRow<{ id: string; alert_id: string | null }>(
        this.db.prepare(`SELECT id, alert_id FROM risk_disputes WHERE id = ?`).get(params.disputeId)
      );
      if (!dispute) {
        throw new RiskDomainError(404, 'DISPUTE_NOT_FOUND', `Contestação '${params.disputeId}' não encontrada`);
      }

      const now = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE risk_disputes
           SET status = ?, resolution_notes = ?, resolved_by = ?, resolved_at = ?
           WHERE id = ?`
        )
        .run(params.outcome, params.resolutionNotes, params.resolvedByUserId, now, params.disputeId);

      let falsePositiveId: string | null = null;
      if (params.outcome === 'UPHELD' && dispute.alert_id) {
        const alert = toPlainRow<{ id: string; rule_code: string }>(
          this.db.prepare(`SELECT id, rule_code FROM risk_alerts WHERE id = ?`).get(dispute.alert_id)
        );
        if (alert) {
          falsePositiveId = `rfp_${randomUUID()}`;
          this.db
            .prepare(
              `INSERT INTO risk_false_positives (id, alert_id, rule_code, reported_by, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`
            )
            .run(
              falsePositiveId,
              alert.id,
              alert.rule_code,
              params.resolvedByUserId,
              `Contestação aceita: ${params.resolutionNotes}`,
              now
            );
          this.db.prepare(`UPDATE risk_alerts SET status = 'CLOSED' WHERE id = ?`).run(alert.id);
        }
      }

      return { disputeId: params.disputeId, status: params.outcome, falsePositiveId };
    });
  }

  listEvents(limit = 100): Record<string, unknown>[] {
    return toPlainRows(
      this.db.prepare(`SELECT * FROM risk_events ORDER BY created_at DESC LIMIT ?`).all(limit)
    );
  }

  listAlerts(status?: string): Record<string, unknown>[] {
    if (status) {
      return toPlainRows(
        this.db
          .prepare(`SELECT * FROM risk_alerts WHERE status = ? ORDER BY created_at DESC`)
          .all(status)
      );
    }
    return toPlainRows(this.db.prepare(`SELECT * FROM risk_alerts ORDER BY created_at DESC`).all());
  }

  listReviewQueue(status?: string): Record<string, unknown>[] {
    if (status) {
      return toPlainRows(
        this.db
          .prepare(`SELECT * FROM risk_review_queue WHERE status = ? ORDER BY created_at DESC`)
          .all(status)
      );
    }
    return toPlainRows(
      this.db.prepare(`SELECT * FROM risk_review_queue ORDER BY created_at DESC`).all()
    );
  }

  listDecisions(reviewId?: string): Record<string, unknown>[] {
    if (reviewId) {
      return toPlainRows(
        this.db
          .prepare(`SELECT * FROM risk_decisions WHERE review_id = ? ORDER BY created_at DESC`)
          .all(reviewId)
      );
    }
    return toPlainRows(this.db.prepare(`SELECT * FROM risk_decisions ORDER BY created_at DESC`).all());
  }

  listFalsePositives(): Record<string, unknown>[] {
    return toPlainRows(
      this.db.prepare(`SELECT * FROM risk_false_positives ORDER BY created_at DESC`).all()
    );
  }
}
