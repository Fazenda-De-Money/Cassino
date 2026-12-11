import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { logAuditEvent } from "@/lib/security/audit";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor } from "@/lib/types";

export const OPERATIONAL_NOTIFICATION_TYPES = [
  "SUPPORT_REPLY",
  "TICKET_STATUS",
  "SECURITY_CHANGE",
  "ACCOUNT_UPDATE",
  "INSTITUTIONAL_NOTICE",
] as const;
export type OperationalNotificationType = (typeof OPERATIONAL_NOTIFICATION_TYPES)[number];

export const NOTIFICATION_STATUSES = ["UNREAD", "READ", "ARCHIVED"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export function createOperationalNotification(input: {
  userId: string;
  type: OperationalNotificationType;
  title: string;
  body: string;
  href?: string;
  relatedTicketId?: string | null;
  dedupKey?: string | null;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const title = assertSafeText(input.title, "notification_title");
  const body = assertSafeText(input.body, "notification_body");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO player_notifications
     (id, user_id, type, title, body, href, status, related_ticket_id, dedup_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'UNREAD', ?, ?, ?)`,
  ).run(
    id,
    input.userId,
    input.type,
    title,
    body,
    input.href ?? "/account/notifications",
    input.relatedTicketId ?? null,
    input.dedupKey ?? null,
    now,
  );
  return db.prepare("SELECT * FROM player_notifications WHERE id = ?").get(id);
}

export function listPlayerNotifications(
  userId: string,
  filters: { status?: NotificationStatus; type?: OperationalNotificationType; page?: number; pageSize?: number },
) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const clauses = ["user_id = ?"];
  const params: Array<string | number> = [userId];
  if (filters.status) {
    clauses.push("status = ?");
    params.push(filters.status);
  } else {
    clauses.push("status != 'ARCHIVED'");
  }
  if (filters.type) {
    clauses.push("type = ?");
    params.push(filters.type);
  }
  const whereSql = clauses.join(" AND ");

  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM player_notifications WHERE ${whereSql}`)
    .get(...params) as { c: number };
  const unreadRow = db
    .prepare("SELECT COUNT(*) as c FROM player_notifications WHERE user_id = ? AND status = 'UNREAD'")
    .get(userId) as { c: number };

  const items = db
    .prepare(
      `SELECT id, type, title, body, href, status, related_ticket_id, created_at, read_at, archived_at
       FROM player_notifications
       WHERE ${whereSql}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset);

  return { items, unreadCount: unreadRow.c, page, pageSize, total: totalRow.c };
}

export function updatePlayerNotificationStatus(
  actor: AuthenticatedActor,
  notificationId: string,
  nextStatus: NotificationStatus,
  ipHash: string,
) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const existing = db
    .prepare("SELECT id, user_id, status FROM player_notifications WHERE id = ?")
    .get(notificationId) as { id: string; user_id: string; status: NotificationStatus } | undefined;

  if (!existing || existing.user_id !== actor.id) {
    throw new ServiceError(404, "NOTIFICATION_NOT_FOUND", "Notificação não encontrada para esta conta.");
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      `UPDATE player_notifications
       SET status = ?,
           read_at = CASE WHEN ? = 'READ' THEN COALESCE(read_at, ?) WHEN ? = 'UNREAD' THEN NULL ELSE read_at END,
           archived_at = CASE WHEN ? = 'ARCHIVED' THEN ? ELSE NULL END
       WHERE id = ?`,
    ).run(nextStatus, nextStatus, now, nextStatus, nextStatus, now, notificationId);

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PLAYER_NOTIFICATION_STATUS_UPDATED",
      resourceType: "player_notifications",
      resourceId: notificationId,
      outcome: "SUCCESS",
      ipHash,
      after: { status: nextStatus },
    });
  });

  return db.prepare("SELECT * FROM player_notifications WHERE id = ?").get(notificationId);
}

export function markAllPlayerNotificationsRead(actor: AuthenticatedActor, ipHash: string) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const now = new Date().toISOString();
  let changes = 0;

  runInTransaction(db, () => {
    const res = db
      .prepare(
        `UPDATE player_notifications
         SET status = 'READ', read_at = COALESCE(read_at, ?)
         WHERE user_id = ? AND status = 'UNREAD'`,
      )
      .run(now, actor.id);
    changes = Number(res.changes ?? 0);

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PLAYER_NOTIFICATIONS_MARKED_ALL_READ",
      resourceType: "player_notifications",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      after: { markedCount: changes },
    });
  });

  return { markedCount: changes, unreadCount: 0 };
}
