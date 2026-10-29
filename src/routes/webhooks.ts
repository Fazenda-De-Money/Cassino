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
          const stdSig = String(request.headers['webhook-signature'] ?? '');
          const hasLegacyShape = /^t=\d+,v1=[0-9a-fA-F]{64}(?:,kid=[a-zA-Z0-9_-]+)?$/.test(sig);
          const hasStdShape = /^v1,[A-Za-z0-9+/=]{32,}/.test(stdSig);
          return `${request.ip}:${provider}:${hasLegacyShape || hasStdShape ? 'signed' : 'unsigned'}`;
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
    const stdHeaders = {
      webhookId: request.headers['webhook-id'] ? String(request.headers['webhook-id']) : undefined,
      webhookTimestamp: request.headers['webhook-timestamp']
        ? String(request.headers['webhook-timestamp'])
        : undefined,
      webhookSignature: request.headers['webhook-signature']
        ? String(request.headers['webhook-signature'])
        : undefined
    };

    const result = deps.processor.ingest({
      provider: paramParse.data,
      rawBody,
      signatureHeader,
      standardWebhook: stdHeaders,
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
