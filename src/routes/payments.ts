import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { IdempotencyConflictError } from '../core/ledger.js';
import type { AuthService } from '../core/auth.js';
import { FinancialCoreError } from '../payments/financial-core/contracts.js';
import type { PaymentService } from '../payments/service.js';
import { CircuitOpenError, DeadlineExceededError } from '../payments/resilience.js';
import { ProviderError } from '../payments/provider.js';
import type { RiskEngine } from '../risk/engine.js';
import { requireAuth } from './guards.js';

const CreateIntentSchema = z
  .object({
    provider: z.enum(['mock', 'synthetic_bank', 'webhook_test']),
    amountMinor: z.number().int().positive().max(10_000_000),
    currency: z.literal('FCT').default('FCT'),
    idempotencyKey: z.string().min(4).max(128),
    simulationMode: z
      .enum([
        'immediate_confirm',
        'delayed_confirm',
        'timeout',
        'temporary_failure',
        'permanent_failure',
        'provider_unavailable',
        'amount_mismatch',
        'manual'
      ])
      .optional(),
    delayMs: z.number().int().min(0).max(5000).optional(),
    failAttempts: z.number().int().min(0).max(5).optional(),
    reportedAmountMinor: z.number().int().positive().optional()
  })
  .strict();

export function registerPaymentRoutes(
  app: FastifyInstance,
  deps: { auth: AuthService; payments: PaymentService; risk: RiskEngine }
): void {
  const authGuard = requireAuth(deps.auth);

  app.post('/api/v1/payments/intents', { preHandler: authGuard }, async (request, reply) => {
    const parsed = CreateIntentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }

    const ctx = request.sessionCtx!;
    try {
      const op = await deps.payments.createIntent({
        userId: ctx.user.id,
        provider: parsed.data.provider,
        amountMinor: parsed.data.amountMinor,
        idempotencyKey: parsed.data.idempotencyKey,
        correlationId: request.id,
        simulationMode: parsed.data.simulationMode,
        delayMs: parsed.data.delayMs,
        failAttempts: parsed.data.failAttempts,
        reportedAmountMinor: parsed.data.reportedAmountMinor
      });
      return reply.code(201).send({ operation: op });
    } catch (error) {
      if (error instanceof IdempotencyConflictError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      if (error instanceof CircuitOpenError || error instanceof DeadlineExceededError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      if (error instanceof ProviderError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      if (error instanceof FinancialCoreError) {
        const mappedStatus = error.statusCode >= 500 ? 503 : error.statusCode;
        return reply.code(mappedStatus).send({ error: error.errorCode, message: error.message });
      }
      throw error;
    }
  });

  app.post('/api/v1/payments/intents/:id/cancel', { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const ctx = request.sessionCtx!;
    try {
      const op = await deps.payments.cancelOperation({
        operationId: id,
        actorUserId: ctx.user.id,
        actorRole: ctx.user.role,
        reason: 'cancelled_by_actor',
        correlationId: request.id
      });
      return { operation: op };
    } catch (error) {
      const err = error as { statusCode?: number; code?: string; message?: string };
      return reply.code(err.statusCode ?? 404).send({
        error: err.code ?? 'NOT_FOUND',
        message: err.message ?? 'Operação não encontrada'
      });
    }
  });

  app.get('/api/v1/payments/intents/:id', { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const ctx = request.sessionCtx!;
    try {
      const op = deps.payments.getOperation(id);
      if (op.userId !== ctx.user.id && ctx.user.role === 'player') {
        return reply.code(403).send({ error: 'FORBIDDEN', message: 'Operação pertence a outro usuário' });
      }
      const history = deps.payments.getOperationHistory(id);
      return { operation: op, history };
    } catch {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Operação não encontrada' });
    }
  });

  // Endpoint defensivo explícito: demonstra que o frontend NUNCA pode confirmar pagamentos
  app.post('/api/v1/payments/intents/:id/confirm-client', { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const ctx = request.sessionCtx!;
    deps.risk.recordEvent({
      userId: ctx.user.id,
      sessionId: ctx.sessionId,
      ip: request.ip,
      ruleCode: 'API_EXPLOIT_ATTEMPT',
      explanation: 'Tentativa bloqueada de confirmar pagamento diretamente a partir do frontend.',
      evidence: { operationId: id }
    });
    return reply.code(403).send({
      error: 'CLIENT_CONFIRMATION_FORBIDDEN',
      message: 'Confirmação direta pelo cliente é proibida; aguarde evento assinado do provedor.'
    });
  });
}
