import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, withTransaction } from '../db/client.js';
import type { PaymentProviderName } from '../payments/provider.js';
import type { RiskEngine } from '../risk/engine.js';
import type { StructuredLogger } from '../security/logger.js';
import type { SecretsManager } from '../security/secrets.js';
import {
  verifyWebhookSignature,
  type SignatureVerificationResult
} from './signature.js';
import {
  DEFAULT_MAX_WEBHOOK_PAYLOAD_BYTES,
  verifyStandardWebhook,
  type StandardWebhookHeaders
} from './standard-webhooks.js';

export const WebhookPayloadSchema = z
  .object({
    eventId: z.string().min(4).max(128),
    eventType: z.enum(['payment.processing', 'payment.confirmed', 'payment.failed', 'payment.reversed']),
    operationId: z.string().min(4).max(128),
    providerTxId: z.string().min(4).max(128),
    amountMinor: z.number().int().positive(),
    currency: z.literal('FCT'),
    occurredAt: z.string().min(10),
    simulateTransientError: z.boolean().optional()
  })
  .strict();

export type WebhookPayload = z.infer<typeof WebhookPayloadSchema>;

export type IngestResult =
  | { status: 'accepted'; statusCode: 202; eventId: string; jobId: string }
  | { status: 'duplicate_ignored'; statusCode: 200; eventId: string }
  | { status: 'rejected'; statusCode: 400 | 401; errorCode: string; reason: string };

export class WebhookProcessor {
  constructor(
    private readonly db: SqliteDatabase,
    private readonly secrets: SecretsManager,
    private readonly risk: RiskEngine,
    private readonly logger: StructuredLogger,
    private readonly toleranceSec = 300,
    private readonly maxPayloadBytes = DEFAULT_MAX_WEBHOOK_PAYLOAD_BYTES
  ) {}

  ingest(params: {
    provider: PaymentProviderName;
    rawBody: Buffer;
    signatureHeader: string | undefined;
    standardWebhook?: StandardWebhookHeaders;
    eventIdHeader?: string;
    sourceIp: string;
    requestId: string;
    nowSec?: number;
  }): IngestResult {
    if (params.rawBody.byteLength > this.maxPayloadBytes) {
      return {
        status: 'rejected',
        statusCode: 400,
        errorCode: 'PAYLOAD_TOO_LARGE',
        reason: `Payload excede limite máximo de ${this.maxPayloadBytes} bytes`
      };
    }

    const useStandard = Boolean(
      params.standardWebhook?.webhookSignature ||
        params.standardWebhook?.webhookId ||
        params.standardWebhook?.webhookTimestamp
    );

    const sigCheck: SignatureVerificationResult = useStandard
      ? verifyStandardWebhook({
          secrets: this.secrets,
          provider: params.provider,
          rawBody: params.rawBody,
          headers: params.standardWebhook ?? {},
          toleranceSec: this.toleranceSec,
          maxPayloadBytes: this.maxPayloadBytes,
          nowSec: params.nowSec
        })
      : verifyWebhookSignature({
          secrets: this.secrets,
          provider: params.provider,
          rawBody: params.rawBody,
          signatureHeader: params.signatureHeader,
          toleranceSec: this.toleranceSec,
          nowSec: params.nowSec
        });

    if (!sigCheck.valid) {
      this.risk.recordEvent({
        ip: params.sourceIp,
        ruleCode: 'ABNORMAL_TOKEN_USAGE',
        explanation: `Webhook rejeitado (${sigCheck.errorCode}): ${sigCheck.reason}`,
        evidence: { provider: params.provider, errorCode: sigCheck.errorCode, requestId: params.requestId }
      });
      this.logger.warn('webhook.rejected', {
        'request.id': params.requestId,
        'webhook.provider': params.provider,
        'error.type': sigCheck.errorCode,
        'result.success': false
      });
      return {
        status: 'rejected',
        statusCode: 401,
        errorCode: sigCheck.errorCode,
        reason: sigCheck.reason
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(params.rawBody.toString('utf8'));
    } catch {
      this.risk.recordEvent({
        ip: params.sourceIp,
        ruleCode: 'API_EXPLOIT_ATTEMPT',
        explanation: 'Payload JSON inválido recebido após assinatura em webhook.',
        evidence: { provider: params.provider, requestId: params.requestId }
      });
      return {
        status: 'rejected',
        statusCode: 400,
        errorCode: 'INVALID_JSON',
        reason: 'Payload JSON malformado'
      };
    }

    const validated = WebhookPayloadSchema.safeParse(parsedJson);
    if (!validated.success) {
      this.risk.recordEvent({
        ip: params.sourceIp,
        ruleCode: 'API_EXPLOIT_ATTEMPT',
        explanation: 'Payload de webhook falhou na validação estrita de contrato.',
        evidence: { provider: params.provider, issues: validated.error.issues.length }
      });
      return {
        status: 'rejected',
        statusCode: 400,
        errorCode: 'INVALID_WEBHOOK_PAYLOAD',
        reason: 'Campos inválidos ou não autorizados no webhook'
      };
    }

    const payload = validated.data;
    if (params.eventIdHeader && params.eventIdHeader !== payload.eventId) {
      return {
        status: 'rejected',
        statusCode: 400,
        errorCode: 'EVENT_ID_MISMATCH',
        reason: 'Header X-Event-Id diverge de payload.eventId'
      };
    }

    const payloadSha256 = createHash('sha256').update(params.rawBody).digest('hex');
    const rawText = params.rawBody.toString('utf8');

    const persisted = withTransaction(this.db, () => {
      const existing = toPlainRow<{ event_id: string }>(
        this.db.prepare(`SELECT event_id FROM webhook_events WHERE event_id = ?`).get(payload.eventId)
      );
      if (existing) {
        return { duplicated: true as const, jobId: null };
      }

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const jobId = `whj_${randomUUID()}`;

      this.db
        .prepare(
          `INSERT INTO webhook_events (
             event_id, provider, event_type, operation_id, provider_tx_id,
             signature_kid, signature_timestamp, payload_sha256, raw_payload,
             status, error_code, received_at, processed_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', NULL, ?, NULL)`
        )
        .run(
          payload.eventId,
          params.provider,
          payload.eventType,
          payload.operationId,
          payload.providerTxId,
          sigCheck.kid,
          sigCheck.timestampSec,
          payloadSha256,
          rawText,
          nowIso
        );

      this.db
        .prepare(
          `INSERT INTO webhook_jobs (
             id, event_id, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at
           ) VALUES (?, ?, 'PENDING', 0, 3, ?, NULL, ?, ?)`
        )
        .run(jobId, payload.eventId, nowMs, nowIso, nowIso);

      return { duplicated: false as const, jobId };
    });

    if (persisted.duplicated) {
      const opRow = toPlainRow<{ user_id: string }>(
        this.db.prepare(`SELECT user_id FROM payment_operations WHERE id = ?`).get(payload.operationId)
      );
      this.risk.recordEvent({
        userId: opRow?.user_id ?? null,
        ip: params.sourceIp,
        ruleCode: 'DUPLICATE_OPERATIONS',
        explanation: `Evento webhook duplicado '${payload.eventId}' ignorado de forma idempotente.`,
        evidence: { eventId: payload.eventId, operationId: payload.operationId }
      });
      this.logger.info('webhook.duplicate_ignored', {
        'request.id': params.requestId,
        'webhook.event_id': payload.eventId,
        'payment.operation_id': payload.operationId,
        'result.success': true
      });
      return {
        status: 'duplicate_ignored',
        statusCode: 200,
        eventId: payload.eventId
      };
    }

    this.logger.info('webhook.accepted', {
      'request.id': params.requestId,
      'webhook.event_id': payload.eventId,
      'webhook.job_id': persisted.jobId,
      'payment.operation_id': payload.operationId,
      'result.success': true
    });

    return {
      status: 'accepted',
      statusCode: 202,
      eventId: payload.eventId,
      jobId: persisted.jobId
    };
  }
}
