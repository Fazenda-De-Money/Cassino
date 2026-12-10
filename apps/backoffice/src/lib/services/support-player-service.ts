import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import {
  resolveAvScannerConfig,
  resolveClamscanConfig,
  scanBufferWithClamd,
  scanBufferWithClamscan,
  type AvScanOutcome,
} from "@/lib/support/av-scanner";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_RELEASED,
  deletePrivateFile,
  QUARANTINE_PENDING,
  QUARANTINE_QUARANTINED,
  readPrivateFile,
  sanitizeOriginalFileName,
  savePrivateFile,
  SCAN_STATUS_CLEAN,
  SCAN_STATUS_FAILED,
  SCAN_STATUS_INFECTED,
  SCAN_STATUS_PENDING,
  SCAN_STATUS_SCANNING,
  SCAN_STATUS_UNSCANNED,
  validateStoredUpload,
} from "@/lib/support/file-storage";
import {
  fetchAttachmentsForTicket,
  makeProtocolCode,
  MAX_ATTACHMENTS_PER_TICKET,
  MAX_PLAYER_REOPEN_COUNT,
  recordSupportAudit,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/support/support-shared";
import type { AuthenticatedActor } from "@/lib/types";

export function createPlayerTicket(input: {
  actor: AuthenticatedActor;
  category: TicketCategory;
  subject: string;
  message: string;
  priority?: TicketPriority;
  idempotencyKey?: string;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const subject = assertSafeText(input.subject, "support_subject");
  const body = assertSafeText(input.message, "support_message");
  const idempotencyKey = input.idempotencyKey?.trim().slice(0, 80) || null;
  const priority: TicketPriority = input.priority ?? "MEDIUM";

  if (idempotencyKey) {
    const existing = db
      .prepare("SELECT id FROM support_tickets WHERE user_id = ? AND idempotency_key = ?")
      .get(input.actor.id, idempotencyKey) as { id: string } | undefined;
    if (existing) {
      return { deduplicated: true, ticket: getPlayerTicketDetail(input.actor.id, existing.id) };
    }
  }

  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const recentCount = db
    .prepare("SELECT COUNT(*) as c FROM support_tickets WHERE user_id = ? AND created_at >= ?")
    .get(input.actor.id, oneHourAgo) as { c: number };
  if (recentCount.c >= 5) {
    throw new ServiceError(429, "TICKET_RATE_LIMITED", "Limite de criação de chamados atingido. Aguarde antes de abrir outro.");
  }

  const ticketId = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const now = new Date().toISOString();
  const protocolCode = makeProtocolCode();

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO support_tickets
       (id, protocol_code, user_id, category, subject, status, priority, idempotency_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
    ).run(ticketId, protocolCode, input.actor.id, input.category, subject, priority, idempotencyKey, now, now);

    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, body, is_internal, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
    ).run(messageId, ticketId, input.actor.id, input.actor.role, body, now);

    db.prepare(
      `INSERT INTO support_status_history (id, ticket_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
       VALUES (?, ?, 'NONE', 'OPEN', ?, ?, 'Chamado aberto pelo usuário.', ?)`,
    ).run(crypto.randomUUID(), ticketId, input.actor.id, input.actor.role, now);

    recordSupportAudit(db, {
      ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "TICKET_CREATED",
      details: { protocolCode, category: input.category, priority },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_TICKET_CREATED",
    });
  });

  return { deduplicated: false, ticket: getPlayerTicketDetail(input.actor.id, ticketId) };
}

export function listPlayerTickets(
  userId: string,
  filters: { status?: TicketStatus; category?: TicketCategory; page?: number; pageSize?: number },
) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 10));
  const offset = (page - 1) * pageSize;

  const clauses = ["t.user_id = ?"];
  const params: Array<string | number> = [userId];
  if (filters.status) {
    clauses.push("t.status = ?");
    params.push(filters.status);
  }
  if (filters.category) {
    clauses.push("t.category = ?");
    params.push(filters.category);
  }
  const whereSql = clauses.join(" AND ");

  const totalRow = db.prepare(`SELECT COUNT(*) as c FROM support_tickets t WHERE ${whereSql}`).get(...params) as { c: number };
  const rows = db
    .prepare(
      `SELECT t.id, t.protocol_code, t.category, t.subject, t.status, t.priority, t.reopened_count,
              t.created_at, t.updated_at, t.resolved_at, t.closed_at,
              (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id AND m.is_internal = 0) as message_count,
              (SELECT COUNT(*) FROM support_attachments a WHERE a.ticket_id = t.id) as attachment_count
       FROM support_tickets t
       WHERE ${whereSql}
       ORDER BY t.updated_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset);

  return { items: rows, page, pageSize, total: totalRow.c };
}

export function getPlayerTicketDetail(userId: string, ticketId: string) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const ticket = db
    .prepare(
      `SELECT id, protocol_code, user_id, category, subject, status, priority, reopened_count,
              created_at, updated_at, resolved_at, closed_at
       FROM support_tickets WHERE id = ?`,
    )
    .get(ticketId) as { id: string; user_id: string; [k: string]: unknown } | undefined;

  if (!ticket || ticket.user_id !== userId) {
    throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado para esta conta.");
  }

  // Notas internas (is_internal = 1) NUNCA são serializadas para rotas do Player.
  const messages = db
    .prepare(
      `SELECT m.id, m.ticket_id, m.sender_id, m.sender_role, m.body, m.created_at,
              COALESCE(u.display_name, 'Atendimento') as sender_name
       FROM support_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.ticket_id = ? AND m.is_internal = 0
       ORDER BY m.created_at ASC`,
    )
    .all(ticketId);

  const history = db
    .prepare(
      `SELECT id, from_status, to_status, changed_by_role, note, created_at
       FROM support_status_history WHERE ticket_id = ? ORDER BY created_at ASC`,
    )
    .all(ticketId);

  return { ticket, messages, attachments: fetchAttachmentsForTicket(db, ticketId), history };
}

export function addPlayerTicketMessage(input: {
  actor: AuthenticatedActor;
  ticketId: string;
  body: string;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const body = assertSafeText(input.body, "support_reply");

  const ticket = db
    .prepare("SELECT id, user_id, status FROM support_tickets WHERE id = ?")
    .get(input.ticketId) as { id: string; user_id: string; status: TicketStatus } | undefined;
  if (!ticket || ticket.user_id !== input.actor.id) {
    throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado para esta conta.");
  }
  if (ticket.status === "CLOSED") {
    throw new ServiceError(409, "TICKET_CLOSED", "Chamado encerrado. Reabra o chamado antes de enviar nova mensagem.");
  }

  const now = new Date().toISOString();
  const messageId = crypto.randomUUID();
  const nextStatus: TicketStatus = ticket.status === "WAITING_USER" ? "IN_PROGRESS" : ticket.status;

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, body, is_internal, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
    ).run(messageId, input.ticketId, input.actor.id, input.actor.role, body, now);

    db.prepare("UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?").run(nextStatus, now, input.ticketId);

    if (nextStatus !== ticket.status) {
      db.prepare(
        `INSERT INTO support_status_history (id, ticket_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Usuário respondeu ao chamado.', ?)`,
      ).run(crypto.randomUUID(), input.ticketId, ticket.status, nextStatus, input.actor.id, input.actor.role, now);
    }

    recordSupportAudit(db, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "PLAYER_REPLY",
      details: { messageId, nextStatus },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_PLAYER_REPLY",
    });
  });

  return getPlayerTicketDetail(input.actor.id, input.ticketId);
}

export function transitionPlayerTicketStatus(input: {
  actor: AuthenticatedActor;
  ticketId: string;
  action: "CLOSE" | "REOPEN";
  note?: string;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const note = input.note?.trim()
    ? assertSafeText(input.note, "support_transition_note")
    : input.action === "CLOSE"
      ? "Chamado encerrado pelo usuário."
      : "Chamado reaberto pelo usuário.";

  const ticket = db
    .prepare("SELECT id, user_id, status, reopened_count FROM support_tickets WHERE id = ?")
    .get(input.ticketId) as { id: string; user_id: string; status: TicketStatus; reopened_count: number } | undefined;
  if (!ticket || ticket.user_id !== input.actor.id) {
    throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado para esta conta.");
  }

  let targetStatus: TicketStatus;
  let reopenIncrement = 0;
  if (input.action === "CLOSE") {
    if (ticket.status === "CLOSED") throw new ServiceError(409, "ALREADY_CLOSED", "Este chamado já está encerrado.");
    targetStatus = "CLOSED";
  } else {
    if (ticket.status !== "RESOLVED" && ticket.status !== "CLOSED") {
      throw new ServiceError(409, "INVALID_REOPEN_STATE", "Somente chamados resolvidos ou encerrados podem ser reabertos.");
    }
    if (ticket.reopened_count >= MAX_PLAYER_REOPEN_COUNT) {
      throw new ServiceError(409, "REOPEN_LIMIT_EXCEEDED", "Limite máximo de reaberturas atingido para este chamado.");
    }
    targetStatus = "OPEN";
    reopenIncrement = 1;
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      `UPDATE support_tickets
       SET status = ?,
           reopened_count = reopened_count + ?,
           closed_at = CASE WHEN ? = 'CLOSED' THEN ? ELSE NULL END,
           updated_at = ?
       WHERE id = ?`,
    ).run(targetStatus, reopenIncrement, targetStatus, now, now, input.ticketId);

    db.prepare(
      `INSERT INTO support_status_history (id, ticket_id, from_status, to_status, changed_by, changed_by_role, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(crypto.randomUUID(), input.ticketId, ticket.status, targetStatus, input.actor.id, input.actor.role, note, now);

    recordSupportAudit(db, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: input.action === "CLOSE" ? "PLAYER_CLOSED" : "PLAYER_REOPENED",
      details: { from: ticket.status, to: targetStatus },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_STATUS_CHANGED",
    });
  });

  return getPlayerTicketDetail(input.actor.id, input.ticketId);
}

export function addPlayerTicketAttachment(input: {
  actor: AuthenticatedActor;
  ticketId: string;
  messageId?: string | null;
  fileName: string;
  declaredMime?: string;
  buffer: Buffer;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const ticket = db
    .prepare("SELECT id, user_id, status FROM support_tickets WHERE id = ?")
    .get(input.ticketId) as { id: string; user_id: string; status: TicketStatus } | undefined;
  if (!ticket || ticket.user_id !== input.actor.id) {
    throw new ServiceError(404, "TICKET_NOT_FOUND", "Chamado não encontrado para esta conta.");
  }
  if (ticket.status === "CLOSED") {
    throw new ServiceError(409, "TICKET_CLOSED", "Chamado encerrado não aceita novos anexos.");
  }

  const existingCount = db
    .prepare("SELECT COUNT(*) as c FROM support_attachments WHERE ticket_id = ?")
    .get(input.ticketId) as { c: number };
  if (existingCount.c >= MAX_ATTACHMENTS_PER_TICKET) {
    throw new ServiceError(409, "MAX_ATTACHMENTS_EXCEEDED", "Limite máximo de 10 anexos por chamado atingido.");
  }

  const validated = validateStoredUpload(input.buffer, {
    allowPdf: true,
    maxBytes: ATTACHMENT_MAX_BYTES,
    declaredMime: input.declaredMime,
  });
  const originalName = sanitizeOriginalFileName(input.fileName);
  const storageKey = savePrivateFile(input.buffer, validated.ext);
  const attachmentId = crypto.randomUUID();
  const now = new Date().toISOString();
  const hasScanner = Boolean(
    resolveAvScannerConfig() || resolveClamscanConfig() || process.env.IGC_AV_SCAN_MODE === "async_queue",
  );
  const initialScanStatus = hasScanner ? SCAN_STATUS_PENDING : SCAN_STATUS_UNSCANNED;
  const initialQuarantine = hasScanner ? QUARANTINE_QUARANTINED : QUARANTINE_PENDING;

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO support_attachments
       (id, ticket_id, message_id, uploader_id, storage_key, original_name, mime_type, byte_size, sha256, scan_status, quarantine_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      attachmentId,
      input.ticketId,
      input.messageId ?? null,
      input.actor.id,
      storageKey,
      originalName,
      validated.mimeType,
      input.buffer.length,
      validated.sha256,
      initialScanStatus,
      initialQuarantine,
      now,
    );
    db.prepare("UPDATE support_tickets SET updated_at = ? WHERE id = ?").run(now, input.ticketId);
    recordSupportAudit(db, {
      ticketId: input.ticketId,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ATTACHMENT_UPLOADED",
      details: { attachmentId, mimeType: validated.mimeType, byteSize: input.buffer.length, scanStatus: initialScanStatus },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ATTACHMENT_UPLOADED",
    });
  });

  return db.prepare("SELECT * FROM support_attachments WHERE id = ?").get(attachmentId);
}

export async function scanTicketAttachment(input: {
  actor: AuthenticatedActor;
  attachmentId: string;
  ticketId?: string;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const row = db
    .prepare("SELECT id, ticket_id, storage_key, scan_status, quarantine_status FROM support_attachments WHERE id = ?")
    .get(input.attachmentId) as
    | { id: string; ticket_id: string; storage_key: string; scan_status: string; quarantine_status: string }
    | undefined;
  if (!row || (input.ticketId && row.ticket_id !== input.ticketId)) {
    throw new ServiceError(404, "ATTACHMENT_NOT_FOUND", "Anexo não encontrado.");
  }
  if (row.scan_status === SCAN_STATUS_INFECTED) {
    throw new ServiceError(409, "ATTACHMENT_INFECTED_LOCKED", "Anexo marcado como infectado não pode ser reprocessado.");
  }
  const cfg = resolveAvScannerConfig();
  const clamscanCfg = resolveClamscanConfig();
  if (!cfg && !clamscanCfg) {
    return db.prepare("SELECT * FROM support_attachments WHERE id = ?").get(row.id);
  }

  db.prepare("UPDATE support_attachments SET scan_status = ?, quarantine_status = ? WHERE id = ?").run(
    SCAN_STATUS_SCANNING,
    QUARANTINE_QUARANTINED,
    row.id,
  );

  let buf: Buffer;
  try {
    buf = readPrivateFile(row.storage_key);
  } catch {
    db.prepare("UPDATE support_attachments SET scan_status = ?, quarantine_status = ? WHERE id = ?").run(
      SCAN_STATUS_FAILED,
      QUARANTINE_QUARANTINED,
      row.id,
    );
    throw new ServiceError(423, "ATTACHMENT_QUARANTINED", "Arquivo indisponível para varredura.");
  }

  let res: AvScanOutcome = cfg
    ? await scanBufferWithClamd(cfg, buf)
    : { status: "SCAN_FAILED", signature: null, detail: "CLAMD_NOT_CONFIGURED" };
  if (res.status === "SCAN_FAILED" && clamscanCfg) {
    res = await scanBufferWithClamscan(clamscanCfg, buf);
  }
  if (res.status === "CLEAN") {
    db.prepare("UPDATE support_attachments SET scan_status = ?, quarantine_status = ? WHERE id = ?").run(
      SCAN_STATUS_CLEAN,
      ATTACHMENT_RELEASED,
      row.id,
    );
    recordSupportAudit(db, {
      ticketId: row.ticket_id,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ATTACHMENT_SCANNED_CLEAN",
      details: { attachmentId: row.id },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ATTACHMENT_SCANNED_CLEAN",
    });
  } else if (res.status === "INFECTED") {
    db.prepare("UPDATE support_attachments SET scan_status = ?, quarantine_status = ? WHERE id = ?").run(
      SCAN_STATUS_INFECTED,
      QUARANTINE_QUARANTINED,
      row.id,
    );
    deletePrivateFile(row.storage_key);
    recordSupportAudit(db, {
      ticketId: row.ticket_id,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ATTACHMENT_INFECTED",
      details: { attachmentId: row.id, signature: res.signature },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ATTACHMENT_INFECTED",
    });
  } else {
    db.prepare("UPDATE support_attachments SET scan_status = ?, quarantine_status = ? WHERE id = ?").run(
      SCAN_STATUS_FAILED,
      QUARANTINE_QUARANTINED,
      row.id,
    );
    recordSupportAudit(db, {
      ticketId: row.ticket_id,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ATTACHMENT_SCAN_FAILED",
      details: { attachmentId: row.id, reason: res.detail },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ATTACHMENT_SCAN_FAILED",
    });
  }

  return db.prepare("SELECT * FROM support_attachments WHERE id = ?").get(row.id);
}

export function readAttachmentForActor(input: {
  actor: AuthenticatedActor;
  attachmentId: string;
  ticketId?: string;
  allowAdmin: boolean;
  ipHash: string;
}) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const row = db
    .prepare(
      `SELECT a.*, t.user_id as ticket_owner_id
       FROM support_attachments a
       JOIN support_tickets t ON t.id = a.ticket_id
       WHERE a.id = ?`,
    )
    .get(input.attachmentId) as
    | {
        id: string;
        ticket_id: string;
        ticket_owner_id: string;
        storage_key: string;
        original_name: string;
        mime_type: string;
        scan_status: string;
        quarantine_status: string;
      }
    | undefined;

  if (!row || (input.ticketId && row.ticket_id !== input.ticketId)) {
    throw new ServiceError(404, "ATTACHMENT_NOT_FOUND", "Anexo não encontrado.");
  }
  if (!input.allowAdmin && row.ticket_owner_id !== input.actor.id) {
    throw new ServiceError(404, "ATTACHMENT_NOT_FOUND", "Anexo não encontrado para esta conta.");
  }
  // Sem antivírus local nada sai da quarentena: arquivo não analisado nunca é tratado como seguro (nem para atendente, nem para titular).
  if (row.quarantine_status !== ATTACHMENT_RELEASED || row.scan_status !== SCAN_STATUS_CLEAN) {
    recordSupportAudit(db, {
      ticketId: row.ticket_id,
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: "ATTACHMENT_DOWNLOAD_BLOCKED",
      details: { attachmentId: row.id, asAdmin: input.allowAdmin, scanStatus: row.scan_status },
      ipHash: input.ipHash,
      auditAction: "SUPPORT_ATTACHMENT_DOWNLOAD_BLOCKED",
    });
    throw new ServiceError(423, "ATTACHMENT_QUARANTINED", "Anexo em quarentena: download bloqueado até análise antivírus.");
  }

  const buffer = readPrivateFile(row.storage_key);
  recordSupportAudit(db, {
    ticketId: row.ticket_id,
    actorId: input.actor.id,
    actorRole: input.actor.role,
    action: "ATTACHMENT_DOWNLOADED",
    details: { attachmentId: row.id, asAdmin: input.allowAdmin },
    ipHash: input.ipHash,
    auditAction: "SUPPORT_ATTACHMENT_DOWNLOADED",
  });

  return {
    buffer,
    mimeType: row.mime_type,
    originalName: row.original_name,
    scanStatus: row.scan_status,
    quarantineStatus: row.quarantine_status,
  };
}
