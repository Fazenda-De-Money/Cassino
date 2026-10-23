import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../security/config.js';
import type { WebhookProcessor } from '../webhooks/processor.js';

const ProviderParamSchema = z.enum(['mock', 'synthetic_bank', 'webhook_test']);

export function registerWebhookRoutes(
  app: FastifyInstance,
  deps: { processor: WebhookProcessor; config: AppConfig }
): void {
  app.post('/api/v1/webhooks/:provider', {
    config: {
      rateLimit: {
        max: deps.config.webhookRateLimitMax,
        timeWindow: deps.config.rateLimitWindowMs,
        keyGenerator: (request) => {
          const provider = String((request.params as { provider?: string }).provider ?? 'unknown');
          const sig = String(request.headers['x-corezero-signature'] ?? '');
          const hasValidShape = /^t=\d+,v1=[0-9a-fA-F]{64}(?:,kid=[a-zA-Z0-9_-]+)?$/.test(sig);
          return `${request.ip}:${provider}:${hasValidShape ? 'signed' : 'unsigned'}`;
        }
      }
    }
  }, async (request, reply) => {
    const paramParse = ProviderParamSchema.safeParse((request.params as { provider?: string }).provider);
    if (!paramParse.success) {
      return reply.code(400).send({ error: 'UNKNOWN_PROVIDER', message: 'Provedor simulado desconhecido' });
    }

    const rawBody =
      request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), 'utf8');
    const signatureHeader = request.headers['x-corezero-signature']
      ? String(request.headers['x-corezero-signature'])
      : undefined;
    const eventIdHeader = request.headers['x-event-id']
      ? String(request.headers['x-event-id'])
      : undefined;

    const result = deps.processor.ingest({
      provider: paramParse.data,
      rawBody,
      signatureHeader,
      eventIdHeader,
      sourceIp: request.ip,
      requestId: request.id
    });

    if (result.status === 'rejected') {
      return reply.code(result.statusCode).send({
        error: result.errorCode,
        message: result.reason
      });
    }
    if (result.status === 'duplicate_ignored') {
      return reply.code(200).send(result);
    }
    return reply.code(202).send(result);
  });
}
