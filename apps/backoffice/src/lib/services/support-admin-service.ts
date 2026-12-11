import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import {
  ADMIN_TRANSITIONS,
  fetchAttachmentsForTicket,
  insertTicketNotification,
  maskEmail,
  recordSupportAudit,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/support/support-shared";
import type { AuthenticatedActor } from "@/lib/types";

export function listAdminTickets(filters: {
  q?: string;
  category?: TicketCategory;
  status?: TicketStatus;
  priority?: TicketPriority;
  assignedTo?: string;
  page?: number;
  pageSize?: number;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (filters.status) {
    clauses.push("t.status = ?");
    params.push(filters.status);
  }
  if (filters.category) {
    clauses.push("t.category = ?");
    params.push(filters.category);
  }
  if (filters.priority) {
    clauses.push("t.priority = ?");
    params.push(filters.priority);
  }
  if (filters.assignedTo === "UNASSIGNED") {
    clauses.push("t.assigned_to IS NULL");
  } else if (filters.assignedTo) {
    clauses.push("t.assigned_to = ?");
    params.push(filters.assignedTo);
  }
  if (filters.q?.trim()) {
    const like = `%${filters.q.trim()}%`;
    clauses.push("(t.protocol_code LIKE ? OR t.subject LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?)");
    params.push(like, like, like, like);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM support_tickets t JOIN users u ON u.id = t.user_id ${whereSql}`)
    .get(...params) as { c: number };

  const rows = db
    .prepare(
      `SELECT t.id, t.protocol_code, t.user_id, t.category, t.subject, t.status, t.priority,
              t.assigned_to, t.reopened_count, t.created_at, t.updated_at, t.resolved_at, t.closed_at,
              u.email as user_email, u.display_name as user_display_name, a.display_name as assignee_name
       FROM support_tickets t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assigned_to
       ${whereSql}
       ORDER BY t.updated_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

  const counterRows = db
    .prepare("SELECT status, COUNT(*) as c FROM support_tickets GROUP BY status")
    .all() as Array<{ status: TicketStatus; c: number }>;
  const counters: Record<TicketStatus, number> & { total: number } = {
    OPEN: 0,
    IN_PROGRESS: 0,
    WAITING_USER: 0,
    RESOLVED: 0,
    CLOSED: 0,
    total: 0,
  };
  for (const row of counterRows) {
    counters[row.status] = row.c;
    counters.total += row.c;
  }

  const operators = db
    .prepare(
      `SELECT id, display_name, role FROM users
       WHERE role IN ('SUPPORT', 'COMPLIANCE', 'ADMIN', 'SUPER_ADMIN') AND status = 'ACTIVE'
       ORDER BY display_name ASC`,
    )
    .all();

  return {
    items: rows.map((row) => ({
      ...row,
      user_email_masked: maskEmail(String(row.user_email ?? "")),
      user_email: undefined,
    })),
    counters,
    operators,
    page,
    pageSize,
    total: totalRow.c,
  };
}

export function getAdminTicketDetail(ticketId: string, opts?: { includeInternalNotes?: boolean }) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const ticket = db
    .prepare(
      `SELECT t.*, u.email as user_email, u.display_name as user_display_name, a.display_name as assignee_name
       FROM support_tickets t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assigned_to
       WHERE t.id = ?`,
    )
    .get(ticketId) as Record<string, unknown> | undefined;

  if (!ticket) {
    throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado.");
  }

  const includeInternal = opts?.includeInternalNotes !== false;
  const messages = db
    .prepare(
      `SELECT m.*, COALESCE(u.display_name, m.sender_role) as sender_name
       FROM support_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = ? ${includeInternal ? "" : "AND m.is_internal = 0"}
       ORDER BY m.created_at ASC`,
    )
    .all(ticketId);

  const history = db
    .prepare("SELECT * FROM support_status_history WHERE ticket_id = ? ORDER BY created_at ASC")
    .all(ticketId);
  const assignments = db
    .prepare(
      `SELECT sa.*, u.display_name as assignee_name, b.display_name as assigned_by_name
       FROM support_assignments sa
       LEFT JOIN users u ON u.id = sa.assigned_to
       LEFT JOIN users b ON b.id = sa.assigned_by
       WHERE sa.ticket_id = ? ORDER BY sa.created_at DESC`,
    )
    .all(ticketId);

  return {
    ticket: { ...ticket, user_email_masked: maskEmail(String(ticket.user_email ?? "")), user_email: undefined },
    messages,
    attachments: fetchAttachmentsForTicket(db, ticketId),
    history,
    assignments,
  };
}

export function adminUpdateTicket(input: {
  actor: AuthenticatedActor;
  ticketId: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  assignedTo?: string | null;
  note?: string;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const ticket = db
    .prepare("SELECT id, user_id, protocol_code, status, priority, assigned_to FROM support_tickets WHERE id = ?")
    .get(input.ticketId) as
    | { id: string; user_id: string; protocol_code: string; status: TicketStatus; priority: TicketPriority; assigned_to: string | null }
    | undefined;
  if (!ticket) throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado.");

  if (input.status && input.status !== ticket.status && !ADMIN_TRANSITIONS[ticket.status].includes(input.status)) {
    throw new ServiceError(409, "INVALID_STATUS_TRANSITION", `Transição inválida de ${ticket.status} para ${input.status}.`);
  }

  if (input.assignedTo !== undefined && input.assignedTo !== null) {
    const targetOp = db
      .prepare("SELECT id FROM users WHERE id = ? AND role IN ('SUPPORT', 'COMPLIANCE', 'ADMIN', 'SUPER_ADMIN') AND status = 'ACTIVE'")
      .get(input.assignedTo);
    if (!targetOp) throw new ServiceError(400, "INVALID_ASSIGNEE", "Responsável selecionado inválido ou inativo.");
  }

  const nextStatus = input.status ?? ticket.status;
  const nextPriority = input.priority ?? ticket.priority;
  const nextAssigned = input.assignedTo !== undefined ? input.assignedTo : ticket.assigned_to;
  const note = input.note?.trim() ? assertSafeText(input.note, "admin_support_note") : "Atualização operacional.";
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE support_tickets
       SET status = ?, priority = ?, assigned_to = ?,
           resolved_at = CASE WHEN ? = 'RESOLVED' THEN COALESCE(resolved_at, ?) ELSE resolved_at END,
           closed_at = CASE WHEN ? = 'CLOSED' THEN ? WHEN ? = 'OPEN' THEN NULL ELSE closed_at END,
           updated_at = ?
       WHERE id = ?`,
    ).run(nextStatus, nextPriority, nextAssigned, nextStatus, now, nextStatus, now, nextStatus, now, input.ticketId);

    if (nextStatus !== ticket.status) {
      db.prepare(
        `INSERT INTO support_status_history (id, ticket_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(crypto.randomUUID(), input.ticketId, ticket.status, nextStatus, input.actor.id, input.actor.role, note, now);

      insertTicketNotification(db, {
        userId: ticket.user_id,
        ticketId: ticket.id,
        type: "TICKET_STATUS",
        title: `Chamado ${ticket.protocol_code} atualizado`,
        body: `Status alterado de ${ticket.status} para ${nextStatus}.`,
        dedupKey: `status:${ticket.id}:${nextStatus}:${now}`,
      });
    }

    if (input.assignedTo !== undefined && nextAssigned !== ticket.assigned_to) {
      db.prepare(
        `INSERT INTO support_assignments (id, ticket_id, assigned_to, assigned_by, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(crypto.randomUUID(), input.ticketId, nextAssigned, input.actor.id, note, now);
    }

    recordSupportAudit(db, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ADMIN_TICKET_UPDATED",
      details: { status: nextStatus, priority: nextPriority, assignedTo: nextAssigned },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ADMIN_UPDATED",
    });
  });

  return getAdminTicketDetail(input.ticketId);
}

export function adminPostTicketMessage(input: {
  actor: AuthenticatedActor;
  ticketId: string;
  body: string;
  isInternal: boolean;
  nextStatus?: TicketStatus;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const body = assertSafeText(input.body, "admin_support_message");

  const ticket = db
    .prepare("SELECT id, user_id, protocol_code, status FROM support_tickets WHERE id = ?")
    .get(input.ticketId) as { id: string; user_id: string; protocol_code: string; status: TicketStatus } | undefined;
  if (!ticket) throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado.");

  const targetStatus =
    input.isInternal
      ? ticket.status
      : input.nextStatus ?? (ticket.status === "OPEN" || ticket.status === "IN_PROGRESS" ? "WAITING_USER" : ticket.status);

  if (targetStatus !== ticket.status && !ADMIN_TRANSITIONS[ticket.status].includes(targetStatus)) {
    throw new ServiceError(409, "INVALID_STATUS_TRANSITION", `Transição inválida de ${ticket.status} para ${targetStatus}.`);
  }

  const now = new Date().toISOString();
  const messageId = crypto.randomUUID();

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, body, is_internal, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(messageId, input.ticketId, input.actor.id, input.actor.role, body, input.isInternal ? 1 : 0, now);

    db.prepare("UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?").run(targetStatus, now, input.ticketId);

    if (targetStatus !== ticket.status) {
      db.prepare(
        `INSERT INTO support_status_history (id, ticket_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Atualizado após resposta da equipe.', ?)`,
      ).run(crypto.randomUUID(), input.ticketId, ticket.status, targetStatus, input.actor.id, input.actor.role, now);
    }

    if (!input.isInternal) {
      insertTicketNotification(db, {
        userId: ticket.user_id,
        ticketId: ticket.id,
        type: "SUPPORT_REPLY",
        title: `Nova resposta no chamado ${ticket.protocol_code}`,
        body: body.slice(0, 140),
        dedupKey: `reply:${messageId}`,
      });
    }

    recordSupportAudit(db, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: input.isInternal ? "ADMIN_INTERNAL_NOTE" : "ADMIN_PUBLIC_REPLY",
      details: { messageId, isInternal: input.isInternal, targetStatus },
      ipHash: input.ipHash,
      auditAction: input.isInternal ? "SUPPORT_INTERNAL_NOTE_ADDED" : "SUPPORT_ADMIN_REPLIED",
    });
  });

  return getAdminTicketDetail(input.ticketId);
}
