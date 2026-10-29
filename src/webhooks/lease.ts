import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import type { PaymentProviderName } from '../payments/provider.js';
import { computeFullJitterDelayMs } from '../payments/resilience.js';

export interface ClaimedWebhookJob {
  id: string;
  event_id: string;
  status: 'PROCESSING';
  attempts: number;
  max_attempts: number;
  next_run_at: number;
  lease_owner: string;
  lease_expires_at: number;
  fencing_token: number;
  reclaimed_count: number;
  provider: PaymentProviderName;
  raw_payload: string;
}

export interface WebhookQueueStats {
  pending: number;
  processing: number;
  retrying: number;
  done: number;
  deadLettered: number;
  openDlq: number;
  expiredLeases: number;
  totalReclaimed: number;
}

export function reclaimExpiredLeases(
  db: SqliteDatabase,
  params: { nowMs: number; baseBackoffMs: number }
): { requeued: number; deadLettered: number } {
  return withTransaction(db, () => {
    const expired = toPlainRows<{
      id: string;
      event_id: string;
      attempts: number;
      max_attempts: number;
      lease_owner: string | null;
      provider: PaymentProviderName;
      raw_payload: string;
    }>(
      db
        .prepare(
          `SELECT j.id, j.event_id, j.attempts, j.max_attempts, j.lease_owner,
                  e.provider, e.raw_payload
           FROM webhook_jobs j
           JOIN webhook_events e ON e.event_id = j.event_id
           WHERE j.status = 'PROCESSING' AND j.lease_expires_at IS NOT NULL AND j.lease_expires_at <= ?
           ORDER BY j.lease_expires_at ASC`
        )
        .all(params.nowMs)
    );

    if (expired.length === 0) {
      return { requeued: 0, deadLettered: 0 };
    }

    const nowIso = new Date(params.nowMs).toISOString();
    let requeued = 0;
    let deadLettered = 0;

    for (const job of expired) {
      const nextAttempts = job.attempts + 1;
      const reason = `Lease expirada para worker '${job.lease_owner ?? 'unknown'}' durante PROCESSING`;

      if (nextAttempts < job.max_attempts) {
        const delayMs = computeFullJitterDelayMs(params.baseBackoffMs, nextAttempts, 2000);
        const upd = db
          .prepare(
            `UPDATE webhook_jobs
             SET status = 'RETRYING',
                 attempts = ?,
                 next_run_at = ?,
                 reclaimed_count = reclaimed_count + 1,
                 lease_owner = NULL,
                 lease_expires_at = NULL,
                 last_error = ?,
                 updated_at = ?
             WHERE id = ? AND status = 'PROCESSING' AND lease_expires_at <= ?`
          )
          .run(nextAttempts, params.nowMs + delayMs, reason, nowIso, job.id, params.nowMs);
        if (upd.changes === 1) {
          requeued++;
        }
      } else {
        const upd = db
          .prepare(
            `UPDATE webhook_jobs
             SET status = 'DEAD_LETTERED',
                 attempts = ?,
                 reclaimed_count = reclaimed_count + 1,
                 lease_owner = NULL,
                 lease_expires_at = NULL,
                 last_error = ?,
                 updated_at = ?
             WHERE id = ? AND status = 'PROCESSING' AND lease_expires_at <= ?`
          )
          .run(nextAttempts, reason, nowIso, job.id, params.nowMs);

        if (upd.changes === 1) {
          db.prepare(
            `UPDATE webhook_events SET status = 'DEAD_LETTERED', error_code = 'LEASE_EXPIRED_MAX_ATTEMPTS', processed_at = ? WHERE event_id = ?`
          ).run(nowIso, job.event_id);

          db.prepare(
            `INSERT INTO webhook_dlq (id, event_id, job_id, provider, reason, error_code, attempts, raw_payload, status, moved_at)
             VALUES (?, ?, ?, ?, ?, 'LEASE_EXPIRED_MAX_ATTEMPTS', ?, ?, 'OPEN', ?)`
          ).run(
            `dlq_${randomUUID()}`,
            job.event_id,
            job.id,
            job.provider,
            reason,
            nextAttempts,
            job.raw_payload,
            nowIso
          );
          deadLettered++;
        }
      }
    }

    return { requeued, deadLettered };
  });
}

export function claimBatchWithLease(
  db: SqliteDatabase,
  params: {
    workerId: string;
    limit: number;
    dueBeforeMs: number;
    leaseNowMs?: number;
    leaseDurationMs: number;
  }
): ClaimedWebhookJob[] {
  return withTransaction(db, () => {
    const candidates = toPlainRows<{
      id: string;
      event_id: string;
      attempts: number;
      max_attempts: number;
      next_run_at: number;
      reclaimed_count: number;
      fencing_token: number;
      provider: PaymentProviderName;
      raw_payload: string;
    }>(
      db
        .prepare(
          `SELECT j.id, j.event_id, j.attempts, j.max_attempts, j.next_run_at,
                  j.reclaimed_count, j.fencing_token, e.provider, e.raw_payload
           FROM webhook_jobs j
           JOIN webhook_events e ON e.event_id = j.event_id
           WHERE j.status IN ('PENDING', 'RETRYING') AND j.next_run_at <= ?
           ORDER BY j.next_run_at ASC, j.created_at ASC
           LIMIT ?`
        )
        .all(params.dueBeforeMs, params.limit)
    );

    if (candidates.length === 0) return [];

    const clockMs = params.leaseNowMs ?? Date.now();
    const nowIso = new Date(clockMs).toISOString();
    const leaseExpiresAt = clockMs + params.leaseDurationMs;
    const claimStmt = db.prepare(
      `UPDATE webhook_jobs
       SET status = 'PROCESSING',
           lease_owner = ?,
           lease_expires_at = ?,
           processing_started_at = ?,
           fencing_token = fencing_token + 1,
           updated_at = ?
       WHERE id = ? AND status IN ('PENDING', 'RETRYING') AND fencing_token = ?`
    );

    const locked: ClaimedWebhookJob[] = [];
    for (const c of candidates) {
      const res = claimStmt.run(
        params.workerId,
        leaseExpiresAt,
        nowIso,
        nowIso,
        c.id,
        c.fencing_token
      );
      if (res.changes === 1) {
        locked.push({
          id: c.id,
          event_id: c.event_id,
          status: 'PROCESSING',
          attempts: c.attempts,
          max_attempts: c.max_attempts,
          next_run_at: c.next_run_at,
          lease_owner: params.workerId,
          lease_expires_at: leaseExpiresAt,
          fencing_token: c.fencing_token + 1,
          reclaimed_count: c.reclaimed_count,
          provider: c.provider,
          raw_payload: c.raw_payload
        });
      }
    }
    return locked;
  });
}

export function getWebhookQueueStats(db: SqliteDatabase, nowMs = Date.now()): WebhookQueueStats {
  const counts = toPlainRow<{
    pending: number;
    processing: number;
    retrying: number;
    done: number;
    dead_lettered: number;
    expired_leases: number;
    total_reclaimed: number;
  }>(
    db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pending,
           COALESCE(SUM(CASE WHEN status = 'PROCESSING' THEN 1 ELSE 0 END), 0) AS processing,
           COALESCE(SUM(CASE WHEN status = 'RETRYING' THEN 1 ELSE 0 END), 0) AS retrying,
           COALESCE(SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END), 0) AS done,
           COALESCE(SUM(CASE WHEN status = 'DEAD_LETTERED' THEN 1 ELSE 0 END), 0) AS dead_lettered,
           COALESCE(SUM(CASE WHEN status = 'PROCESSING' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ? THEN 1 ELSE 0 END), 0) AS expired_leases,
           COALESCE(SUM(reclaimed_count), 0) AS total_reclaimed
         FROM webhook_jobs`
      )
      .get(nowMs)
  );
  const openDlq =
    toPlainRow<{ c: number }>(
      db.prepare(`SELECT COUNT(*) AS c FROM webhook_dlq WHERE status = 'OPEN'`).get()
    )?.c ?? 0;

  return {
    pending: Number(counts?.pending ?? 0),
    processing: Number(counts?.processing ?? 0),
    retrying: Number(counts?.retrying ?? 0),
    done: Number(counts?.done ?? 0),
    deadLettered: Number(counts?.dead_lettered ?? 0),
    openDlq: Number(openDlq),
    expiredLeases: Number(counts?.expired_leases ?? 0),
    totalReclaimed: Number(counts?.total_reclaimed ?? 0)
  };
}
