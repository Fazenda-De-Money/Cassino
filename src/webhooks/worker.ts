import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import { recordAuditLog } from '../core/audit.js';
import type { PaymentProviderName } from '../payments/provider.js';
import { computeFullJitterDelayMs } from '../payments/resilience.js';
import type { PaymentService } from '../payments/service.js';
import type { RiskEngine } from '../risk/engine.js';
import type { StructuredLogger } from '../security/logger.js';
import type { WebhookPayload } from './processor.js';

interface JobRow {
  id: string;
  event_id: string;
  status: 'PENDING' | 'PROCESSING' | 'RETRYING' | 'DONE' | 'DEAD_LETTERED';
  attempts: number;
  max_attempts: number;
  next_run_at: number;
  provider: PaymentProviderName;
  raw_payload: string;
}

class RetryableJobError extends Error {
  constructor(
    public readonly errorCode: string,
    message: string
  ) {
    super(message);
    this.name = 'RetryableJobError';
  }
}

export class WebhookWorker {
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private transientFailuresLeft = new Map<string, number>();

  constructor(
    private readonly db: SqliteDatabase,
    private readonly payments: PaymentService,
    private readonly risk: RiskEngine,
    private readonly logger: StructuredLogger,
    private readonly baseBackoffMs = 20
  ) {}

  configureTransientFailures(eventId: string, count: number): void {
    this.transientFailuresLeft.set(eventId, count);
  }

  start(intervalMs = 50): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.isPolling) return;
      this.isPolling = true;
      void this.processNextBatch(10).finally(() => {
        this.isPolling = false;
      });
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async drain(maxRounds = 20): Promise<number> {
    let total = 0;
    for (let i = 0; i < maxRounds; i++) {
      const processed = await this.processNextBatch(25, Number.MAX_SAFE_INTEGER);
      total += processed;
      if (processed === 0) break;
    }
    return total;
  }

  async processNextBatch(limit = 10, nowOverrideMs?: number): Promise<number> {
    const nowMs = nowOverrideMs ?? Date.now();
    const claimedJobs = withTransaction(this.db, () => {
      const candidates = toPlainRows<JobRow>(
        this.db
          .prepare(
            `SELECT j.id, j.event_id, j.status, j.attempts, j.max_attempts, j.next_run_at,
                    e.provider, e.raw_payload
             FROM webhook_jobs j
             JOIN webhook_events e ON e.event_id = j.event_id
             WHERE j.status IN ('PENDING', 'RETRYING') AND j.next_run_at <= ?
             ORDER BY j.next_run_at ASC, j.created_at ASC
             LIMIT ?`
          )
          .all(nowMs, limit)
      );
      if (candidates.length === 0) return [];
      const markClaimed = this.db.prepare(
        `UPDATE webhook_jobs SET status = 'PROCESSING', updated_at = ? WHERE id = ? AND status IN ('PENDING', 'RETRYING')`
      );
      const nowIso = new Date().toISOString();
      const locked: JobRow[] = [];
      for (const job of candidates) {
        const res = markClaimed.run(nowIso, job.id);
        if (res.changes === 1) {
          locked.push({ ...job, status: 'PROCESSING' });
        }
      }
      return locked;
    });

    let count = 0;
    for (const job of claimedJobs) {
      await this.processSingleJob(job);
      count++;
    }
    return count;
  }

  private async processSingleJob(job: JobRow): Promise<void> {
    const payload = JSON.parse(job.raw_payload) as WebhookPayload;
    const correlationId = `job_${job.id}`;

    try {
      const left = this.transientFailuresLeft.get(job.event_id) ?? 0;
      if (left > 0) {
        this.transientFailuresLeft.set(job.event_id, left - 1);
        throw new RetryableJobError('SIMULATED_TRANSIENT_FAILURE', 'Falha transiente simulada no worker');
      }
      if (payload.simulateTransientError && job.attempts < job.max_attempts) {
        throw new RetryableJobError(
          'FORCED_TRANSIENT_FAILURE',
          'Falha recorrente forçada para exercitar retry e DLQ'
        );
      }

      const op = this.payments.getOperation(payload.operationId);

      // Validação de origem, identificador e valor
      if (op.provider !== job.provider) {
        this.markEventFailed(job.event_id, job.id, 'PROVIDER_ORIGIN_MISMATCH', 'Origem do provedor diverge', job.raw_payload, job.provider, job.attempts);
        return;
      }

      if (op.providerTxId !== payload.providerTxId) {
        this.payments.transitionState({
          operationId: op.id,
          toState: 'RECONCILIATION_REQUIRED',
          reason: `providerTxId divergente: local=${op.providerTxId}, webhook=${payload.providerTxId}`,
          actor: `webhook:${job.provider}`,
          correlationId
        });
        this.risk.recordEvent({
          userId: op.userId,
          ruleCode: 'RECORD_INCONSISTENCY',
          explanation: 'Identificador de transação do provedor diverge do registro local.',
          evidence: { operationId: op.id, localTx: op.providerTxId, webhookTx: payload.providerTxId }
        });
        this.markEventFailed(job.event_id, job.id, 'PROVIDER_TX_MISMATCH', 'providerTxId divergente', job.raw_payload, job.provider, job.attempts);
        return;
      }

      if (payload.amountMinor !== op.expectedAmountMinor || payload.currency !== op.currency) {
        if (op.state !== 'RECONCILIATION_REQUIRED') {
          this.payments.transitionState({
            operationId: op.id,
            toState: 'RECONCILIATION_REQUIRED',
            reason: `Divergência de valor no webhook: esperado=${op.expectedAmountMinor}, recebido=${payload.amountMinor}`,
            actor: `webhook:${job.provider}`,
            correlationId
          });
        }
        this.risk.recordEvent({
          userId: op.userId,
          ruleCode: 'RECORD_INCONSISTENCY',
          explanation: 'Divergência de valor detectada durante processamento assíncrono de webhook.',
          evidence: {
            operationId: op.id,
            expectedAmountMinor: op.expectedAmountMinor,
            webhookAmountMinor: payload.amountMinor
          }
        });
        this.markEventFailed(job.event_id, job.id, 'AMOUNT_MISMATCH', 'Divergência de valor', job.raw_payload, job.provider, job.attempts);
        return;
      }

      // Tratamento de eventos fora de ordem ou estados incompatíveis
      if (payload.eventType === 'payment.processing') {
        if (op.state === 'CREATED' || op.state === 'PENDING') {
          this.payments.transitionState({
            operationId: op.id,
            toState: 'PROCESSING',
            reason: `webhook_event:${payload.eventId}`,
            actor: `webhook:${job.provider}`,
            correlationId
          });
          this.markDone(job.event_id, job.id, 'PROCESSED');
        } else {
          // Evento atrasado/fora de ordem após estado mais avançado (ex.: CONFIRMED)
          this.markDone(job.event_id, job.id, 'IGNORED_STALE');
        }
        return;
      }

      if (payload.eventType === 'payment.failed') {
        if (op.state === 'CREATED' || op.state === 'PENDING' || op.state === 'PROCESSING') {
          this.payments.transitionState({
            operationId: op.id,
            toState: 'FAILED',
            reason: `webhook_failed:${payload.eventId}`,
            actor: `webhook:${job.provider}`,
            correlationId
          });
          this.markDone(job.event_id, job.id, 'PROCESSED');
        } else {
          this.markDone(job.event_id, job.id, 'IGNORED_STALE');
        }
        return;
      }

      if (payload.eventType === 'payment.confirmed') {
        // Se evento chegou fora de ordem (antes de PROCESSING), valida out-of-band no provedor simulado
        if (op.state === 'CREATED' || op.state === 'PENDING') {
          const provider = this.payments.getProvider(op.provider);
          const remote = await provider.getOperationStatus(op.providerTxId);
          if (remote && remote.amountMinor !== op.expectedAmountMinor) {
            this.payments.transitionState({
              operationId: op.id,
              toState: 'RECONCILIATION_REQUIRED',
              reason: 'Divergência detectada em checagem out-of-band de evento fora de ordem',
              actor: `webhook:${job.provider}`,
              correlationId
            });
            this.markEventFailed(job.event_id, job.id, 'OUT_OF_BAND_AMOUNT_MISMATCH', 'Divergência out-of-band', job.raw_payload, job.provider, job.attempts);
            return;
          }
        }

        if (op.state === 'FAILED' || op.state === 'CANCELLED' || op.state === 'REVERSED') {
          this.payments.transitionState({
            operationId: op.id,
            toState: 'RECONCILIATION_REQUIRED',
            reason: `Confirmação recebida após estado terminal '${op.state}'`,
            actor: `webhook:${job.provider}`,
            correlationId
          });
          this.risk.recordEvent({
            userId: op.userId,
            ruleCode: 'RECORD_INCONSISTENCY',
            explanation: `Webhook de confirmação recebido após estado terminal '${op.state}'.`,
            evidence: { operationId: op.id, terminalState: op.state, eventId: payload.eventId }
          });
          this.markEventFailed(job.event_id, job.id, 'CONFLICTING_TERMINAL_STATE', 'Conflito de estado', job.raw_payload, job.provider, job.attempts);
          return;
        }

        await this.payments.confirmAndCredit({
          operationId: op.id,
          reason: `webhook_confirmed:${payload.eventId}`,
          actor: `webhook:${job.provider}`,
          correlationId
        });
        this.markDone(job.event_id, job.id, 'PROCESSED');
        return;
      }

      if (payload.eventType === 'payment.reversed') {
        if (op.state !== 'CONFIRMED' && op.state !== 'REVERSED') {
          this.payments.transitionState({
            operationId: op.id,
            toState: 'RECONCILIATION_REQUIRED',
            reason: `Reversão recebida para operação em estado '${op.state}'`,
            actor: `webhook:${job.provider}`,
            correlationId
          });
          this.markEventFailed(job.event_id, job.id, 'INVALID_REVERSAL_STATE', 'Reversão fora de estado CONFIRMED', job.raw_payload, job.provider, job.attempts);
          return;
        }

        await this.payments.reverseAndDebit({
          operationId: op.id,
          reason: `webhook_reversed:${payload.eventId}`,
          actor: `webhook:${job.provider}`,
          correlationId
        });
        this.markDone(job.event_id, job.id, 'PROCESSED');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isRetryable = error instanceof RetryableJobError;
      const nextAttempts = job.attempts + 1;

      if (isRetryable && nextAttempts < job.max_attempts) {
        const delay = computeFullJitterDelayMs(this.baseBackoffMs, nextAttempts, 2000);
        const nowIso = new Date().toISOString();
        this.db
          .prepare(
            `UPDATE webhook_jobs
             SET status = 'RETRYING', attempts = ?, next_run_at = ?, last_error = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(nextAttempts, Date.now() + delay, msg, nowIso, job.id);

        this.logger.warn('webhook.job_retry_scheduled', {
          'webhook.event_id': job.event_id,
          'webhook.job_id': job.id,
          'webhook.attempts': nextAttempts,
          'retry.delay_ms': delay,
          'error.message': msg
        });
      } else {
        const errorCode = error instanceof RetryableJobError ? error.errorCode : 'WORKER_PROCESSING_ERROR';
        this.markEventFailed(
          job.event_id,
          job.id,
          errorCode,
          msg,
          job.raw_payload,
          job.provider,
          nextAttempts
        );
      }
    }
  }

  private markDone(eventId: string, jobId: string, status: 'PROCESSED' | 'IGNORED_STALE'): void {
    const now = new Date().toISOString();
    withTransaction(this.db, () => {
      this.db
        .prepare(`UPDATE webhook_events SET status = ?, processed_at = ? WHERE event_id = ?`)
        .run(status, now, eventId);
      this.db
        .prepare(`UPDATE webhook_jobs SET status = 'DONE', updated_at = ? WHERE id = ?`)
        .run(now, jobId);
    });
    this.logger.info('webhook.job_completed', {
      'webhook.event_id': eventId,
      'webhook.job_id': jobId,
      'webhook.status': status,
      'result.success': true
    });
  }

  private markEventFailed(
    eventId: string,
    jobId: string,
    errorCode: string,
    reason: string,
    rawPayload: string,
    provider: PaymentProviderName,
    attempts: number
  ): void {
    const now = new Date().toISOString();
    withTransaction(this.db, () => {
      this.db
        .prepare(
          `UPDATE webhook_events SET status = 'DEAD_LETTERED', error_code = ?, processed_at = ? WHERE event_id = ?`
        )
        .run(errorCode, now, eventId);
      this.db
        .prepare(
          `UPDATE webhook_jobs SET status = 'DEAD_LETTERED', attempts = ?, last_error = ?, updated_at = ? WHERE id = ?`
        )
        .run(attempts, reason, now, jobId);
      this.db
        .prepare(
          `INSERT INTO webhook_dlq (id, event_id, job_id, provider, reason, error_code, attempts, raw_payload, status, moved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
        )
        .run(`dlq_${randomUUID()}`, eventId, jobId, provider, reason, errorCode, attempts, rawPayload, now);
    });
    this.logger.error('webhook.moved_to_dlq', {
      'webhook.event_id': eventId,
      'webhook.job_id': jobId,
      'error.type': errorCode,
      'error.message': reason,
      'result.success': false
    });
  }

  listDlq(status?: 'OPEN' | 'REPLAYED' | 'DISCARDED'): Record<string, unknown>[] {
    if (status) {
      return toPlainRows(
        this.db.prepare(`SELECT * FROM webhook_dlq WHERE status = ? ORDER BY moved_at DESC`).all(status)
      );
    }
    return toPlainRows(this.db.prepare(`SELECT * FROM webhook_dlq ORDER BY moved_at DESC`).all());
  }

  replayDlqItem(dlqId: string, adminUserId: string, correlationId: string): {
    dlqId: string;
    eventId: string;
    jobId: string;
  } {
    return withTransaction(this.db, () => {
      const dlq = toPlainRow<{
        id: string;
        event_id: string;
        job_id: string;
        raw_payload: string;
        status: string;
      }>(this.db.prepare(`SELECT * FROM webhook_dlq WHERE id = ?`).get(dlqId));
      if (!dlq) {
        const err = new Error(`Item de DLQ '${dlqId}' não encontrado`) as Error & {
          statusCode: number;
          code: string;
        };
        err.statusCode = 404;
        err.code = 'DLQ_NOT_FOUND';
        throw err;
      }

      // Limpa flag de falha forçada para permitir recuperação controlada no replay
      const parsed = JSON.parse(dlq.raw_payload) as Record<string, unknown>;
      if (parsed.simulateTransientError === true) {
        parsed.simulateTransientError = false;
        this.db
          .prepare(`UPDATE webhook_events SET raw_payload = ? WHERE event_id = ?`)
          .run(JSON.stringify(parsed), dlq.event_id);
      }

      const nowIso = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE webhook_jobs
           SET status = 'PENDING', attempts = 0, next_run_at = ?, last_error = NULL, updated_at = ?
           WHERE id = ?`
        )
        .run(Date.now(), nowIso, dlq.job_id);

      this.db
        .prepare(`UPDATE webhook_events SET status = 'RECEIVED', error_code = NULL WHERE event_id = ?`)
        .run(dlq.event_id);

      this.db
        .prepare(`UPDATE webhook_dlq SET status = 'REPLAYED', replayed_at = ?, replayed_by = ? WHERE id = ?`)
        .run(nowIso, adminUserId, dlqId);

      recordAuditLog(this.db, {
        actorUserId: adminUserId,
        action: 'WEBHOOK_DLQ_REPLAYED',
        resourceType: 'webhook_dlq',
        resourceId: dlqId,
        details: { eventId: dlq.event_id, jobId: dlq.job_id },
        correlationId
      });

      return { dlqId, eventId: dlq.event_id, jobId: dlq.job_id };
    });
  }
}
