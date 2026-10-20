import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

const REDACT_KEYS = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "token",
  "refreshtoken",
  "accesstoken",
  "secret",
  "mfasecret",
  "mfa_secret_enc",
  "csrftoken",
]);

export function redactSensitive(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(",")}}`;
}

export interface AuditEventInput {
  actorId?: string | null;
  actorRole?: string | null;
  sessionId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: "SUCCESS" | "DENIED" | "ERROR";
  justification?: string | null;
  ipHash?: string | null;
  before?: unknown;
  after?: unknown;
}

export function computeAuditEntryHash(
  prevHash: string,
  fields: {
    id: string;
    createdAt: string;
    actorId: string | null;
    actorRole: string | null;
    sessionId: string | null;
    action: string;
    resourceType: string;
    resourceId: string | null;
    outcome: string;
    justification: string | null;
    ipHash: string | null;
    beforeJson: string | null;
    afterJson: string | null;
  },
): string {
  return crypto
    .createHash("sha256")
    .update(`${prevHash}|${canonicalStringify(fields)}`)
    .digest("hex");
}

export function logAuditEvent(db: DatabaseSync, input: AuditEventInput): string {
  const id = `aud_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  const prevRow = db
    .prepare("SELECT entry_hash FROM audit_logs ORDER BY seq DESC LIMIT 1")
    .get() as { entry_hash: string } | undefined;
  const prevHash = prevRow?.entry_hash ?? "GENESIS_IGAMING_CORE_0000000000000000";

  const beforeJson = input.before !== undefined ? JSON.stringify(redactSensitive(input.before)) : null;
  const afterJson = input.after !== undefined ? JSON.stringify(redactSensitive(input.after)) : null;

  const entryHash = computeAuditEntryHash(prevHash, {
    id,
    createdAt,
    actorId: input.actorId ?? null,
    actorRole: input.actorRole ?? null,
    sessionId: input.sessionId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    outcome: input.outcome,
    justification: input.justification ?? null,
    ipHash: input.ipHash ?? null,
    beforeJson,
    afterJson,
  });

  db.prepare(
    `INSERT INTO audit_logs (
      id, created_at, actor_id, actor_role, session_id, action, resource_type, resource_id,
      outcome, justification, ip_hash, before_json, after_json, prev_hash, entry_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    createdAt,
    input.actorId ?? null,
    input.actorRole ?? null,
    input.sessionId ?? null,
    input.action,
    input.resourceType,
    input.resourceId ?? null,
    input.outcome,
    input.justification ?? null,
    input.ipHash ?? null,
    beforeJson,
    afterJson,
    prevHash,
    entryHash,
  );
  return id;
}

export function verifyAuditChain(db: DatabaseSync): {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
} {
  const rows = db
    .prepare(
      `SELECT seq, id, created_at, actor_id, actor_role, session_id, action, resource_type, resource_id,
              outcome, justification, ip_hash, before_json, after_json, prev_hash, entry_hash
       FROM audit_logs ORDER BY seq ASC`,
    )
    .all() as Array<Record<string, unknown>>;

  let expectedPrev = "GENESIS_IGAMING_CORE_0000000000000000";
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, checkedCount: rows.length, brokenAtSeq: Number(row.seq) };
    }
    const recomputed = computeAuditEntryHash(String(row.prev_hash), {
      id: String(row.id),
      createdAt: String(row.created_at),
      actorId: (row.actor_id as string | null) ?? null,
      actorRole: (row.actor_role as string | null) ?? null,
      sessionId: (row.session_id as string | null) ?? null,
      action: String(row.action),
      resourceType: String(row.resource_type),
      resourceId: (row.resource_id as string | null) ?? null,
      outcome: String(row.outcome),
      justification: (row.justification as string | null) ?? null,
      ipHash: (row.ip_hash as string | null) ?? null,
      beforeJson: (row.before_json as string | null) ?? null,
      afterJson: (row.after_json as string | null) ?? null,
    });
    if (recomputed !== row.entry_hash) {
      return { valid: false, checkedCount: rows.length, brokenAtSeq: Number(row.seq) };
    }
    expectedPrev = String(row.entry_hash);
  }
  return { valid: true, checkedCount: rows.length, brokenAtSeq: null };
}

export function emitSecurityAlert(
  db: DatabaseSync,
  input: {
    severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    alertType: string;
    userId?: string | null;
    actorId?: string | null;
    ipHash?: string | null;
    summary: string;
    details?: Record<string, unknown>;
  },
): string {
  const id = `alt_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO security_alerts (
      id, created_at, severity, alert_type, user_id, actor_id, ip_hash, summary, details_json, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
  ).run(
    id,
    now,
    input.severity,
    input.alertType,
    input.userId ?? null,
    input.actorId ?? null,
    input.ipHash ?? null,
    input.summary,
    JSON.stringify(redactSensitive(input.details ?? {})),
    now,
  );
  return id;
}
