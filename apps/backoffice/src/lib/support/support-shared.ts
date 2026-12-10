import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { logAuditEvent } from "@/lib/security/audit";
import type { Role } from "@/lib/types";

export const TICKET_CATEGORIES = [
  "ACCESS_ISSUE",
  "MY_ACCOUNT",
  "SECURITY",
  "TECHNICAL_ERROR",
  "PRIVACY",
  "SUGGESTIONS",
  "OTHER",
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_USER", "RESOLVED", "CLOSED"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const MAX_PLAYER_REOPEN_COUNT = 3;
export const MAX_ATTACHMENTS_PER_TICKET = 10;

export const ADMIN_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ["IN_PROGRESS", "WAITING_USER", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["OPEN", "WAITING_USER", "RESOLVED", "CLOSED"],
  WAITING_USER: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  RESOLVED: ["OPEN", "IN_PROGRESS", "CLOSED"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
};

export function maskEmail(email: string): string {
  const [local = "user", domain = "lab.local"] = email.split("@");
  return `${local.slice(0, 2)}***@${domain}`;
}

export function makeProtocolCode(): string {
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return `SUP-${stamp}-${suffix}`;
}

export function recordSupportAudit(
  db: DatabaseSync,
  input: {
    ticketId: string | null;
    actorId: string;
    actorRole: string;
    action: string;
    details?: Record<string, unknown>;
    ipHash: string;
    auditAction: string;
  },
): void {
  db.prepare(
    `INSERT INTO support_audit_events (id, ticket_id, actor_id, actor_role, action, details_json, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    input.ticketId,
    input.actorId,
    input.actorRole,
    input.action,
    input.details ? JSON.stringify(input.details) : null,
    input.ipHash,
    new Date().toISOString(),
  );
  logAuditEvent(db, {
    actorId: input.actorId,
    actorRole: input.actorRole as Role,
    action: input.auditAction,
    resourceType: "support_ticket",
    resourceId: input.ticketId ?? undefined,
    outcome: "SUCCESS",
    ipHash: input.ipHash,
    after: input.details,
  });
}

export function insertTicketNotification(
  db: DatabaseSync,
  input: {
    userId: string;
    ticketId: string;
    type: "SUPPORT_REPLY" | "TICKET_STATUS";
    title: string;
    body: string;
    dedupKey: string;
  },
): void {
  const prefRow = db
    .prepare("SELECT notify_support_reply, notify_ticket_status FROM player_account_preferences WHERE user_id = ?")
    .get(input.userId) as { notify_support_reply: number; notify_ticket_status: number } | undefined;
  const enabled =
    input.type === "SUPPORT_REPLY" ? (prefRow?.notify_support_reply ?? 1) === 1 : (prefRow?.notify_ticket_status ?? 1) === 1;
  if (!enabled) return;

  db.prepare(
    `INSERT OR IGNORE INTO player_notifications
     (id, user_id, type, title, body, href, status, related_ticket_id, dedup_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'UNREAD', ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    input.userId,
    input.type,
    input.title,
    input.body,
    `/account/support/${input.ticketId}`,
    input.ticketId,
    input.dedupKey,
    new Date().toISOString(),
  );
}

export function fetchAttachmentsForTicket(db: DatabaseSync, ticketId: string) {
  return db
    .prepare(
      `SELECT id, ticket_id, message_id, uploader_id, original_name, mime_type, byte_size, sha256,
              scan_status, quarantine_status, created_at
       FROM support_attachments
       WHERE ticket_id = ?
       ORDER BY created_at ASC`,
    )
    .all(ticketId);
}
