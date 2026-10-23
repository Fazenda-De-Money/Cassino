import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AuthService } from '../core/auth.js';
import type { RiskEngine } from '../risk/engine.js';
import type { SecretsManager } from '../security/secrets.js';
import { requireAdminStepUp, requireAuth, requireRole } from './guards.js';

const DecisionBodySchema = z
  .object({
    decision: z.enum(['APPROVE_LEGITIMATE', 'FALSE_POSITIVE', 'ESCALATE', 'MONITOR']),
    justification: z.string().min(5).max(500)
  })
  .strict();

const OpenDisputeSchema = z
  .object({
    alertId: z.string().min(4).max(128).optional(),
    reason: z.string().min(5).max(500),
    evidenceText: z.string().min(5).max(2000)
  })
  .strict();

const ResolveDisputeSchema = z
  .object({
    outcome: z.enum(['UPHELD', 'REJECTED']),
    resolutionNotes: z.string().min(5).max(500)
  })
  .strict();

export function registerRiskRoutes(
  app: FastifyInstance,
  deps: { auth: AuthService; risk: RiskEngine; secrets: SecretsManager }
): void {
  const authGuard = requireAuth(deps.auth);
  const operatorGuard = [
    authGuard,
    requireRole(['analyst', 'admin'], deps.risk),
    requireAdminStepUp(deps.secrets, deps.risk)
  ];

  app.get('/api/v1/risk/events', { preHandler: operatorGuard }, async () => {
    return { events: deps.risk.listEvents(100) };
  });

  app.get('/api/v1/risk/assessments/:userId', { preHandler: operatorGuard }, async (request) => {
    const { userId } = request.params as { userId: string };
    return { assessment: deps.risk.evaluateUser(userId) };
  });

  app.get('/api/v1/risk/alerts', { preHandler: operatorGuard }, async () => {
    return { alerts: deps.risk.listAlerts() };
  });

  app.get('/api/v1/risk/review-queue', { preHandler: operatorGuard }, async () => {
    return { queue: deps.risk.listReviewQueue() };
  });

  app.get('/api/v1/risk/decisions', { preHandler: operatorGuard }, async () => {
    return { decisions: deps.risk.listDecisions() };
  });

  app.post('/api/v1/risk/review-queue/:id/decide', { preHandler: operatorGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = DecisionBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const result = deps.risk.recordReviewDecision({
      reviewId: id,
      decidedByUserId: request.sessionCtx!.user.id,
      decision: parsed.data.decision,
      justification: parsed.data.justification
    });
    return { result };
  });

  app.post('/api/v1/risk/disputes', { preHandler: authGuard }, async (request, reply) => {
    const parsed = OpenDisputeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const dispute = deps.risk.openDispute({
      userId: request.sessionCtx!.user.id,
      alertId: parsed.data.alertId,
      reason: parsed.data.reason,
      evidenceText: parsed.data.evidenceText
    });
    return reply.code(201).send({ dispute });
  });

  app.post('/api/v1/risk/disputes/:id/resolve', { preHandler: operatorGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = ResolveDisputeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const result = deps.risk.resolveDispute({
      disputeId: id,
      resolvedByUserId: request.sessionCtx!.user.id,
      outcome: parsed.data.outcome,
      resolutionNotes: parsed.data.resolutionNotes
    });
    return { result };
  });

  app.get('/api/v1/risk/false-positives', { preHandler: operatorGuard }, async () => {
    return { falsePositives: deps.risk.listFalsePositives() };
  });
}
