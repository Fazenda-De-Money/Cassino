import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthError, type AuthService } from '../core/auth.js';
import type { RiskEngine } from '../risk/engine.js';
import type { AppConfig } from '../security/config.js';
import { requireAuth } from './guards.js';

const RegisterBodySchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(10).max(128),
    role: z.string().optional()
  })
  .strict();

const LoginBodySchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1).max(128)
  })
  .strict();

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: { auth: AuthService; risk: RiskEngine; config: AppConfig }
): void {
  app.post('/api/v1/auth/register', {
    config: { rateLimit: { max: deps.config.authRateLimitMax, timeWindow: deps.config.rateLimitWindowMs } }
  }, async (request, reply) => {
    const parsed = RegisterBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }

    if (parsed.data.role && parsed.data.role !== 'player') {
      deps.risk.recordEvent({
        ip: request.ip,
        ruleCode: 'PERMISSION_CHANGE_ATTEMPT',
        explanation: `Tentativa de registro público solicitando role privilegiado '${parsed.data.role}'.`,
        evidence: { email: parsed.data.email, requestedRole: parsed.data.role }
      });
      return reply.code(403).send({
        error: 'PRIVILEGE_ESCALATION_BLOCKED',
        message: 'Auto-atribuição de papel privilegiado não é permitida'
      });
    }

    try {
      const user = deps.auth.register({
        email: parsed.data.email,
        password: parsed.data.password,
        correlationId: request.id
      });
      return reply.code(201).send({ user });
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      throw error;
    }
  });

  app.post('/api/v1/auth/login', {
    config: { rateLimit: { max: deps.config.authRateLimitMax, timeWindow: deps.config.rateLimitWindowMs } }
  }, async (request, reply) => {
    const parsed = LoginBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }

    try {
      const result = deps.auth.login({
        email: parsed.data.email,
        password: parsed.data.password,
        ip: request.ip,
        userAgent: String(request.headers['user-agent'] ?? 'unknown'),
        deviceFingerprint: request.headers['x-device-fingerprint']
          ? String(request.headers['x-device-fingerprint'])
          : undefined,
        correlationId: request.id
      });
      return reply.code(200).send(result);
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      throw error;
    }
  });

  app.post(
    '/api/v1/auth/logout',
    { preHandler: requireAuth(deps.auth) },
    async (request, reply) => {
      const ctx = request.sessionCtx!;
      deps.auth.revokeSession(ctx.sessionId, ctx.user.id, request.id);
      return reply.code(200).send({ revoked: true, sessionId: ctx.sessionId });
    }
  );

  app.get(
    '/api/v1/auth/me',
    { preHandler: requireAuth(deps.auth) },
    async (request) => {
      return { user: request.sessionCtx!.user, sessionId: request.sessionCtx!.sessionId };
    }
  );
}
