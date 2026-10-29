import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import { recordAuditLog } from '../core/audit.js';
import { FinancialCoreError } from '../payments/financial-core/contracts.js';
import { computeFullJitterDelayMs } from '../payments/resilience.js';
import type { PaymentService } from '../payments/service.js';
import type { RiskEngine } from '../risk/engine.js';
import type { StructuredLogger } from '../security/logger.js';
import {
  claimBatchWithLease,
  getWebhookQueueStats,
  reclaimExpiredLeases,
  type ClaimedWebhookJob,
  type WebhookQueueStats
} from './lease.js';
import type { WebhookPayload } from './processor.js';

class RetryableJobError extends Error {
  constructor(
    public readonly errorCode: string,
    message: string
  ) {
    super(message);
    this.name = 'RetryableJobError';
  }
}

export interface WebhookWorkerStatus {
  workerId: string;
  running: boolean;
  isPolling: boolean;
  leaseDurationMs: number;
  queue: WebhookQueueStats;
}

export interface WebhookWorkerOptions {
  baseBackoffMs?: number;
  leaseDurationMs?: number;
  workerId?: string;
}

export class WebhookWorker {
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private activePollPromise: Promise<number> | null = null;
  private transientFailuresLeft = new Map<string, number>();
  private readonly baseBackoffMs: number;
  private readonly leaseDurationMs: number;
  public readonly workerId: string;

  constructor(
    private readonly db: SqliteDatabase,
    private readonly payments: PaymentService,
    private readonly risk: RiskEngine,
    private readonly logger: StructuredLogger,
    optionsOrBackoff: number | WebhookWorkerOptions = 20
  ) {
    const opts: WebhookWorkerOptions =
      typeof optionsOrBackoff === 'number' ? { baseBackoffMs: optionsOrBackoff } : optionsOrBackoff;
    this.baseBackoffMs = opts.baseBackoffMs ?? 20;
    this.leaseDurationMs = opts.leaseDurationMs ?? 30000;
    this.workerId = opts.workerId ?? `wrk_${randomUUID().slice(0, 8)}`;
  }

  configureTransientFailures(eventId: string, count: number): void {
    this.transientFailuresLeft.set(eventId, count);
  }

  start(intervalMs = 25, batchSize = 50): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.isPolling) return;
      this.isPolling = true;
      const p = this.processNextBatch(batchSize).finally(() => {
        this.isPolling = false;
        this.activePollPromise = null;
      });
      this.activePollPromise = p;
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async stopAsync(): Promise<void> {
    this.stop();
    if (this.activePollPromise) {
      await this.activePollPromise.catch(() => 0);
    }
  }

  getStatus(): WebhookWorkerStatus {
    return {
      workerId: this.workerId,
      running: this.timer !== null,
      isPolling: this.isPolling,
      leaseDurationMs: this.leaseDurationMs,
      queue: getWebhookQueueStats(this.db)
    };
  }

  async drain(maxRounds = 20): Promise<number> {
    let total = 0;
    for (let i = 0; i < maxRounds; i++) {
      const processed = await this.processNextBatch(25, Date.now(), Number.MAX_SAFE_INTEGER);
      total += processed;
      if (processed === 0) break;
    }
    return total;
  }

  async processNextBatch(
    limit = 10,
    nowOverrideMs?: number,
    dueBeforeOverrideMs?: number
  ): Promise<number> {
    const nowMs = nowOverrideMs ?? Date.now();
    const dueBeforeMs = dueBeforeOverrideMs ?? nowMs;

    const reclaimed = reclaimExpiredLeases(this.db, {
      nowMs,
      baseBackoffMs: this.baseBackoffMs
    });
    if (reclaimed.requeued > 0 || reclaimed.deadLettered > 0) {
      this.logger.warn('webhook.leases_reclaimed', {
        'worker.id': this.workerId,
        'lease.requeued': reclaimed.requeued,
        'lease.dead_lettered': reclaimed.deadLettered
      });
    }

    const claimedJobs = claimBatchWithLease(this.db, {
      workerId: this.workerId,
      limit,
      dueBeforeMs,
      leaseNowMs: nowMs,
      leaseDurationMs: this.leaseDurationMs
    });

    let count = 0;
    for (const job of claimedJobs) {
      await this.processSingleJob(job);
      count++;
    }
    return count;
  }

  private async processSingleJob(job: ClaimedWebhookJob): Promise<void> {
    const payload = JSON.parse(job.raw_payload) as WebhookPayload;
    const correlationId = `job_${job.id}_f${job.fencing_token}`;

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
        this.markEventFailed(job, 'PROVIDER_ORIGIN_MISMATCH', 'Origem do provedor diverge', job.attempts);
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
        this.markEventFailed(job, 'PROVIDER_TX_MISMATCH', 'providerTxId divergente', job.attempts);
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
        this.markEventFailed(job, 'AMOUNT_MISMATCH', 'Divergência de valor', job.attempts);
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
          this.markDone(job, 'PROCESSED');
        } else {
          this.markDone(job, 'IGNORED_STALE');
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
          this.markDone(job, 'PROCESSED');
        } else {
          this.markDone(job, 'IGNORED_STALE');
        }
        return;
      }

      if (payload.eventType === 'payment.confirmed') {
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
            this.markEventFailed(job, 'OUT_OF_BAND_AMOUNT_MISMATCH', 'Divergência out-of-band', job.attempts);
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
          this.markEventFailed(job, 'CONFLICTING_TERMINAL_STATE', 'Conflito de estado', job.attempts);
          return;
        }

        await this.payments.confirmAndCredit({
          operationId: op.id,
          reason: `webhook_confirmed:${payload.eventId}`,
          actor: `webhook:${job.provider}`,
          correlationId
        });
        this.markDone(job, 'PROCESSED');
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
          this.markEventFailed(job, 'INVALID_REVERSAL_STATE', 'Reversão fora de estado CONFIRMED', job.attempts);
          return;
        }

        await this.payments.reverseAndDebit({
          operationId: op.id,
          reason: `webhook_reversed:${payload.eventId}`,
          actor: `webhook:${job.provider}`,
          correlationId
        });
        this.markDone(job, 'PROCESSED');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isRetryable =
        error instanceof RetryableJobError ||
        (error instanceof FinancialCoreError && error.retryable);
      const nextAttempts = job.attempts + 1;

      if (isRetryable && nextAttempts < job.max_attempts) {
        this.scheduleRetry(job, nextAttempts, msg);
      } else {
        const errorCode =
          error instanceof RetryableJobError
            ? error.errorCode
            : error instanceof FinancialCoreError
              ? error.errorCode
              : 'WORKER_PROCESSING_ERROR';
        this.markEventFailed(job, errorCode, msg, nextAttempts);
      }
    }
  }

  private scheduleRetry(job: ClaimedWebhookJob, nextAttempts: number, reason: string): void {
    const delay = computeFullJitterDelayMs(this.baseBackoffMs, nextAttempts, 2000);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE webhook_jobs
         SET status = 'RETRYING',
             attempts = ?,
             next_run_at = ?,
             lease_owner = NULL,
             lease_expires_at = NULL,
             last_error = ?,
             updated_at = ?
         WHERE id = ? AND status = 'PROCESSING' AND lease_owner = ? AND fencing_token = ?`
      )
      .run(nextAttempts, Date.now() + delay, reason, nowIso, job.id, job.lease_owner, job.fencing_token);

    if (res.changes !== 1) {
      this.logger.warn('webhook.stale_lease_write_blocked', {
        'worker.id': this.workerId,
        'webhook.job_id': job.id,
        'webhook.fencing_token': job.fencing_token,
        action: 'schedule_retry'
      });
      return;
    }

    this.logger.warn('webhook.job_retry_scheduled', {
      'worker.id': this.workerId,
      'webhook.event_id': job.event_id,
      'webhook.job_id': job.id,
      'webhook.attempts': nextAttempts,
      'retry.delay_ms': delay,
      'error.message': reason
    });
  }

  private markDone(job: ClaimedWebhookJob, status: 'PROCESSED' | 'IGNORED_STALE'): void {
    const now = new Date().toISOString();
    const updated = withTransaction(this.db, () => {
      const upd = this.db
        .prepare(
          `UPDATE webhook_jobs
           SET status = 'DONE', lease_owner = NULL, lease_expires_at = NULL, updated_at = ?
           WHERE id = ? AND status = 'PROCESSING' AND lease_owner = ? AND fencing_token = ?`
        )
        .run(now, job.id, job.lease_owner, job.fencing_token);
      if (upd.changes !== 1) return false;

      this.db
        .prepare(`UPDATE webhook_events SET status = ?, processed_at = ? WHERE event_id = ?`)
        .run(status, now, job.event_id);
      return true;
    });

    if (!updated) {
      this.logger.warn('webhook.stale_lease_write_blocked', {
        'worker.id': this.workerId,
        'webhook.job_id': job.id,
        'webhook.fencing_token': job.fencing_token,
        action: 'mark_done'
      });
      return;
    }

    this.logger.info('webhook.job_completed', {
      'worker.id': this.workerId,
      'webhook.event_id': job.event_id,
      'webhook.job_id': job.id,
      'webhook.status': status,
      'result.success': true
    });
  }

  private markEventFailed(
    job: ClaimedWebhookJob,
    errorCode: string,
    reason: string,
    attempts: number
  ): void {
    const now = new Date().toISOString();
    const updated = withTransaction(this.db, () => {
      const upd = this.db
        .prepare(
          `UPDATE webhook_jobs
           SET status = 'DEAD_LETTERED',
               attempts = ?,
               lease_owner = NULL,
               lease_expires_at = NULL,
               last_error = ?,
               updated_at = ?
           WHERE id = ? AND status = 'PROCESSING' AND lease_owner = ? AND fencing_token = ?`
        )
        .run(attempts, reason, now, job.id, job.lease_owner, job.fencing_token);
      if (upd.changes !== 1) return false;

      this.db
        .prepare(
          `UPDATE webhook_events SET status = 'DEAD_LETTERED', error_code = ?, processed_at = ? WHERE event_id = ?`
        )
        .run(errorCode, now, job.event_id);
      this.db
        .prepare(
          `INSERT INTO webhook_dlq (id, event_id, job_id, provider, reason, error_code, attempts, raw_payload, status, moved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
        )
        .run(
          `dlq_${randomUUID()}`,
          job.event_id,
          job.id,
          job.provider,
          reason,
          errorCode,
          attempts,
          job.raw_payload,
          now
        );
      return true;
    });

    if (!updated) {
      this.logger.warn('webhook.stale_lease_write_blocked', {
        'worker.id': this.workerId,
        'webhook.job_id': job.id,
        'webhook.fencing_token': job.fencing_token,
        action: 'mark_failed'
      });
      return;
    }

    this.logger.error('webhook.moved_to_dlq', {
      'worker.id': this.workerId,
      'webhook.event_id': job.event_id,
      'webhook.job_id': job.id,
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
           SET status = 'PENDING',
               attempts = 0,
               next_run_at = ?,
               lease_owner = NULL,
               lease_expires_at = NULL,
               last_error = NULL,
               updated_at = ?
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
