import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AuthService } from '../core/auth.js';
import { IdempotencyConflictError, InsufficientCreditsError, type LedgerService } from '../core/ledger.js';
import type { RoundsService } from '../core/rounds.js';
import { requireAuth } from './guards.js';

const ReserveRoundSchema = z
  .object({
    stakeMinor: z.number().int().positive().max(1_000_000),
    clientSeed: z.string().min(4).max(128),
    idempotencyKey: z.string().min(4).max(128)
  })
  .strict();

export function registerLedgerAndRoundRoutes(
  app: FastifyInstance,
  deps: { auth: AuthService; ledger: LedgerService; rounds: RoundsService }
): void {
  const authGuard = requireAuth(deps.auth);

  app.get('/api/v1/ledger/balance', { preHandler: authGuard }, async (request) => {
    return deps.ledger.getUserBalance(request.sessionCtx!.user.id);
  });

  app.get('/api/v1/ledger/history', { preHandler: authGuard }, async (request) => {
    const items = deps.ledger.getUserHistory(request.sessionCtx!.user.id, 100);
    return { items };
  });

  app.post('/api/v1/rounds/reserve', { preHandler: authGuard }, async (request, reply) => {
    const parsed = ReserveRoundSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const round = deps.rounds.reserveRound({
        userId: request.sessionCtx!.user.id,
        stakeMinor: parsed.data.stakeMinor,
        clientSeed: parsed.data.clientSeed,
        idempotencyKey: parsed.data.idempotencyKey
      });
      return reply.code(201).send({ round });
    } catch (error) {
      if (error instanceof IdempotencyConflictError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      if (error instanceof InsufficientCreditsError) {
        return reply.code(409).send({ error: error.code, message: error.message });
      }
      throw error;
    }
  });

  app.post('/api/v1/rounds/:id/execute', { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const round = deps.rounds.executeRound(id, request.sessionCtx!.user.id);
      return { round };
    } catch (error) {
      return reply.code(400).send({
        error: 'ROUND_EXECUTE_ERROR',
        message: error instanceof Error ? error.message : 'Erro ao executar rodada'
      });
    }
  });

  app.post('/api/v1/rounds/:id/settle', { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const round = deps.rounds.settleRound(id, request.sessionCtx!.user.id);
      return { round };
    } catch (error) {
      return reply.code(400).send({
        error: 'ROUND_SETTLE_ERROR',
        message: error instanceof Error ? error.message : 'Erro ao liquidar rodada'
      });
    }
  });

  app.get('/api/v1/rounds', { preHandler: authGuard }, async (request) => {
    const rounds = deps.rounds.listUserRounds(request.sessionCtx!.user.id, 50);
    return { rounds };
  });
}
