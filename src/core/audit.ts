import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { redactSensitive } from '../security/logger.js';

export function recordAuditLog(
  db: SqliteDatabase,
  params: {
    actorUserId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    details?: Record<string, unknown>;
    correlationId: string;
  }
): string {
  const id = `aud_${randomUUID()}`;
  const safeDetails = redactSensitive(params.details ?? {});
  db.prepare(
    `INSERT INTO audit_logs (
       id, actor_user_id, action, resource_type, resource_id, details_json, correlation_id, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.actorUserId ?? null,
    params.action,
    params.resourceType,
    params.resourceId ?? null,
    JSON.stringify(safeDetails),
    params.correlationId,
    new Date().toISOString()
  );
  return id;
}
