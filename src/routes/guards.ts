import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuthError, type SessionContext, type UserRole } from '../core/auth.js';
import type { RiskEngine } from '../risk/engine.js';
import type { SecretsManager } from '../security/secrets.js';
import { verifyAdminStepUp } from '../security/stepup.js';
import type { AuthService } from '../core/auth.js';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: Buffer;
    sessionCtx?: SessionContext;
  }
}

export function extractBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export function requireAuth(auth: AuthService) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const token = extractBearerToken(request);
    if (!token) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Token Bearer obrigatório' });
    }
    try {
      const ctx = auth.authenticateToken({
        rawToken: token,
        ip: request.ip,
        userAgent: String(request.headers['user-agent'] ?? 'unknown'),
        deviceFingerprint: request.headers['x-device-fingerprint']
          ? String(request.headers['x-device-fingerprint'])
          : undefined
      });
      request.sessionCtx = ctx;
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({ error: error.code, message: error.message });
      }
      throw error;
    }
  };
}

export function requireRole(roles: UserRole[], risk: RiskEngine) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = request.sessionCtx;
    if (!ctx) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Sessão não autenticada' });
    }
    if (!roles.includes(ctx.user.role)) {
      risk.recordEvent({
        userId: ctx.user.id,
        sessionId: ctx.sessionId,
        ip: request.ip,
        ruleCode: 'SUSPICIOUS_ADMIN_ACCESS',
        explanation: `Usuário '${ctx.user.role}' tentou acessar rota restrita a [${roles.join(', ')}].`,
        evidence: { method: request.method, url: request.url, role: ctx.user.role }
      });
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Permissão insuficiente' });
    }
  };
}

export function requireAdminStepUp(secrets: SecretsManager, risk: RiskEngine) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = request.sessionCtx;
    if (!ctx) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Sessão não autenticada' });
    }
    const header = request.headers['x-admin-stepup']
      ? String(request.headers['x-admin-stepup'])
      : undefined;
    const pathOnly = request.url.split('?')[0] ?? request.url;
    const check = verifyAdminStepUp({
      secrets,
      headerValue: header,
      userId: ctx.user.id,
      method: request.method,
      path: pathOnly
    });
    if (!check.valid) {
      risk.recordEvent({
        userId: ctx.user.id,
        sessionId: ctx.sessionId,
        ip: request.ip,
        ruleCode: 'SUSPICIOUS_ADMIN_ACCESS',
        explanation: `Falha de verificação step-up administrativa (${check.reason}).`,
        evidence: { method: request.method, path: pathOnly, reason: check.reason }
      });
      return reply.code(403).send({
        error: 'STEPUP_REQUIRED',
        message: 'Step-up HMAC administrativo inválido ou ausente',
        reason: check.reason
      });
    }
  };
}
