import { getDb, runInTransaction } from "@/db";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { ROLE_HIERARCHY } from "@/lib/security/rbac";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor, Role } from "@/lib/types";

const USER_SORT_ALLOWLIST: Record<string, string> = {
  created_at: "u.created_at",
  email: "u.email",
  role: "u.role",
  status: "u.status",
  risk_score: "v.risk_score",
};

export function getDashboardStats() {
  const db = getDb();
  const totalUsers = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
  const activeUsers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE status = 'ACTIVE'").get() as { c: number }).c;
  const activeSessions = (
    db.prepare("SELECT COUNT(*) as c FROM sessions WHERE revoked_at IS NULL AND expires_at > ?").get(new Date().toISOString()) as {
      c: number;
    }
  ).c;
  const openAlerts = (
    db.prepare("SELECT COUNT(*) as c FROM security_alerts WHERE status IN ('OPEN','INVESTIGATING')").get() as { c: number }
  ).c;
  const pendingApprovals = (
    db.prepare("SELECT COUNT(*) as c FROM approval_requests WHERE status = 'PENDING'").get() as { c: number }
  ).c;
  const totalCredits = (
    db.prepare("SELECT COALESCE(SUM(available_credits + locked_credits), 0) as s FROM virtual_wallets").get() as { s: number }
  ).s;
  const totalPoints = (
    db.prepare("SELECT COALESCE(SUM(points_balance), 0) as s FROM reward_wallets").get() as { s: number }
  ).s;
  const recentAudit = db
    .prepare("SELECT seq, id, created_at, actor_role, action, resource_type, outcome FROM audit_logs ORDER BY seq DESC LIMIT 8")
    .all();
  const recentAlerts = db
    .prepare("SELECT id, created_at, severity, alert_type, summary, status FROM security_alerts ORDER BY created_at DESC LIMIT 5")
    .all();

  return {
    kpis: {
      totalUsers,
      activeUsers,
      activeSessions,
      openAlerts,
      pendingApprovals,
      totalCredits,
      totalPoints,
    },
    recentAudit,
    recentAlerts,
  };
}

function sanitizePagination(rawPage?: number, rawPageSize?: number, maxSize = 50) {
  const parsedPage = Number.isFinite(rawPage) ? Math.trunc(rawPage as number) : 1;
  const parsedSize = Number.isFinite(rawPageSize) ? Math.trunc(rawPageSize as number) : 20;
  const page = Math.max(1, parsedPage);
  const pageSize = Math.min(maxSize, Math.max(1, parsedSize));
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset };
}

export function listUsersAdmin(params: {
  search?: string;
  role?: string;
  status?: string;
  sortBy?: string;
  sortDir?: string;
  page?: number;
  pageSize?: number;
}) {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(params.page, params.pageSize, 50);

  const where: string[] = [];
  const args: Array<string | number> = [];

  if (params.search?.trim()) {
    const q = `%${params.search.trim().toLowerCase()}%`;
    where.push("(LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?)");
    args.push(q, q, q);
  }
  if (params.role) {
    where.push("u.role = ?");
    args.push(params.role);
  }
  if (params.status) {
    where.push("u.status = ?");
    args.push(params.status);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sortCol = USER_SORT_ALLOWLIST[params.sortBy || "created_at"] || "u.created_at";
  const sortDir = params.sortDir?.toUpperCase() === "ASC" ? "ASC" : "DESC";

  const total = (
    db
      .prepare(`SELECT COUNT(*) as c FROM users u JOIN user_verifications v ON v.user_id = u.id ${whereSql}`)
      .get(...args) as { c: number }
  ).c;

  const items = db
    .prepare(
      `SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at,
              v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier,
              w.available_credits, rw.points_balance
       FROM users u
       JOIN user_verifications v ON v.user_id = u.id
       LEFT JOIN virtual_wallets w ON w.user_id = u.id
       LEFT JOIN reward_wallets rw ON rw.user_id = u.id
       ${whereSql}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset);

  return { items, total, page, pageSize };
}

export function getUserDetailAdmin(userId: string) {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, role, status, declared_birth_year,
              region_code, locale, timezone, mfa_enabled, suspended_until, self_excluded_until, closed_at, created_at
       FROM users WHERE id = ?`,
    )
    .get(userId);
  if (!user) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
  const verifications = db.prepare("SELECT * FROM user_verifications WHERE user_id = ?").get(userId);
  const limits = db.prepare("SELECT * FROM user_limits WHERE user_id = ?").get(userId);
  const wallet = db.prepare("SELECT * FROM virtual_wallets WHERE user_id = ?").get(userId);
  const rewardWallet = db.prepare("SELECT * FROM reward_wallets WHERE user_id = ?").get(userId);
  return { user, verifications, limits, wallet, rewardWallet };
}

export function reviewUserVerificationAdmin(
  actor: AuthenticatedActor,
  targetUserId: string,
  input: {
    kycStatus: "PENDING_SIMULATED" | "VERIFIED_SIMULATED" | "MANUAL_REVIEW" | "REJECTED_SIMULATED";
    eligibilityStatus: "ELIGIBLE" | "RESTRICTED_REGION" | "SELF_EXCLUDED" | "SUSPENDED";
    riskScore: number;
    justification: string;
  },
  ipHash: string,
) {
  const db = getDb();
  const justification = assertSafeText(input.justification, "justification");
  const riskTier = input.riskScore >= 75 ? "CRITICAL" : input.riskScore >= 50 ? "HIGH" : input.riskScore >= 25 ? "MEDIUM" : "LOW";
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    const res = db
      .prepare(
        `UPDATE user_verifications
         SET kyc_status = ?, eligibility_status = ?, risk_score = ?, risk_tier = ?,
             reviewed_by = ?, reviewed_at = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .run(input.kycStatus, input.eligibilityStatus, input.riskScore, riskTier, actor.id, now, now, targetUserId);
    if (res.changes === 0) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "ADMIN_VERIFICATION_REVIEWED",
      resourceType: "user_verifications",
      resourceId: targetUserId,
      outcome: "SUCCESS",
      justification,
      ipHash,
      after: { kycStatus: input.kycStatus, eligibilityStatus: input.eligibilityStatus, riskScore: input.riskScore, riskTier },
    });
  });
  return db.prepare("SELECT * FROM user_verifications WHERE user_id = ?").get(targetUserId);
}

export function listWalletsAdmin(rawPage = 1, rawPageSize = 20, search = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const where = search.trim() ? "WHERE LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ?" : "";
  const args = search.trim() ? [`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`] : [];
  const total = (
    db.prepare(`SELECT COUNT(*) as c FROM virtual_wallets w JOIN users u ON u.id = w.user_id ${where}`).get(...args) as {
      c: number;
    }
  ).c;
  const items = db
    .prepare(
      `SELECT w.*, u.email, u.synthetic_handle, u.status as user_status, COALESCE(rw.points_balance, 0) as reward_points
       FROM virtual_wallets w
       JOIN users u ON u.id = w.user_id
       LEFT JOIN reward_wallets rw ON rw.user_id = w.user_id
       ${where}
       ORDER BY w.updated_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function listTransactionsAdmin(rawPage = 1, rawPageSize = 20, entryType = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const where = entryType ? "WHERE l.entry_type = ?" : "";
  const args = entryType ? [entryType] : [];
  const total = (db.prepare(`SELECT COUNT(*) as c FROM ledger_entries l ${where}`).get(...args) as { c: number }).c;
  const items = db
    .prepare(
      `SELECT l.*, u.synthetic_handle, u.email
       FROM ledger_entries l JOIN users u ON u.id = l.user_id
       ${where} ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function listRoundsAdmin(rawPage = 1, rawPageSize = 20, outcome = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const where = outcome ? "WHERE g.outcome = ?" : "";
  const args = outcome ? [outcome] : [];
  const total = (db.prepare(`SELECT COUNT(*) as c FROM game_rounds g ${where}`).get(...args) as { c: number }).c;
  const items = db
    .prepare(
      `SELECT g.*, u.synthetic_handle, u.email
       FROM game_rounds g JOIN users u ON u.id = g.user_id
       ${where} ORDER BY g.settled_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function listSessionsAdmin(rawPage = 1, rawPageSize = 25, onlyActive = false) {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const now = new Date().toISOString();
  const where = onlyActive ? "WHERE s.revoked_at IS NULL AND s.expires_at > ?" : "";
  const args = onlyActive ? [now] : [];
  const total = (db.prepare(`SELECT COUNT(*) as c FROM sessions s ${where}`).get(...args) as { c: number }).c;
  const items = db
    .prepare(
      `SELECT s.id, s.user_id, s.family_id, s.generation, s.mfa_verified, s.ip_hash, s.user_agent_label,
              s.created_at, s.last_active_at, s.idle_expires_at, s.expires_at, s.revoked_at, s.revoked_reason,
              u.email, u.synthetic_handle, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
       ${where} ORDER BY s.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function revokeSessionAdmin(actor: AuthenticatedActor, sessionId: string, reason: string, ipHash: string) {
  const db = getDb();
  const safeReason = assertSafeText(reason, "reason");
  const target = db
    .prepare(
      "SELECT s.id, s.user_id, u.role as target_role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?",
    )
    .get(sessionId) as { id: string; user_id: string; target_role: Role } | undefined;

  if (!target) throw new ServiceError(404, "SESSION_NOT_FOUND", "Sessão não encontrada.");
  if (ROLE_HIERARCHY[actor.role] < ROLE_HIERARCHY[target.target_role]) {
    throw new ServiceError(403, "ROLE_HIERARCHY_VIOLATION", "Hierarquia insuficiente para revogar sessão de operador superior.");
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = ?, revoked_by = ? WHERE id = ?",
    ).run(now, safeReason, actor.id, sessionId);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE session_id = ?").run(
      now,
      sessionId,
    );
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "ADMIN_SESSION_REVOKED",
      resourceType: "session",
      resourceId: sessionId,
      outcome: "SUCCESS",
      justification: safeReason,
      ipHash,
    });
  });
}

export function listSecurityAlertsAdmin(rawPage = 1, rawPageSize = 25, status = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const where = status ? "WHERE status = ?" : "";
  const args = status ? [status] : [];
  const total = (db.prepare(`SELECT COUNT(*) as c FROM security_alerts ${where}`).get(...args) as { c: number }).c;
  const items = db
    .prepare(`SELECT * FROM security_alerts ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function triageSecurityAlertAdmin(
  actor: AuthenticatedActor,
  alertId: string,
  input: { status: "INVESTIGATING" | "RESOLVED" | "FALSE_POSITIVE"; resolutionNote: string },
  ipHash: string,
) {
  const db = getDb();
  const note = assertSafeText(input.resolutionNote, "resolutionNote");
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    const res = db
      .prepare("UPDATE security_alerts SET status = ?, triaged_by = ?, resolution_note = ?, updated_at = ? WHERE id = ?")
      .run(input.status, actor.id, note, now, alertId);
    if (res.changes === 0) throw new ServiceError(404, "ALERT_NOT_FOUND", "Alerta não encontrado.");

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "ADMIN_ALERT_TRIAGED",
      resourceType: "security_alert",
      resourceId: alertId,
      outcome: "SUCCESS",
      justification: note,
      ipHash,
      after: { status: input.status },
    });
  });
  return db.prepare("SELECT * FROM security_alerts WHERE id = ?").get(alertId);
}

export function listReconciliationReports() {
  const db = getDb();
  const reports = db.prepare("SELECT * FROM reconciliation_reports ORDER BY generated_at DESC LIMIT 30").all();
  const liveWalletSum = (
    db.prepare("SELECT COALESCE(SUM(available_credits + locked_credits), 0) as s FROM virtual_wallets").get() as { s: number }
  ).s;
  const liveLedgerSum = (
    db.prepare("SELECT COALESCE(SUM(amount_credits), 0) as s FROM ledger_entries WHERE status = 'CONFIRMED'").get() as { s: number }
  ).s;
  return {
    reports,
    liveCheck: {
      liveWalletSum,
      liveLedgerSum,
      discrepancyCredits: liveWalletSum - liveLedgerSum,
      balanced: liveWalletSum === liveLedgerSum,
    },
  };
}

export function listAuditLogsAdmin(rawPage = 1, rawPageSize = 30, outcome = "", action = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const where: string[] = [];
  const args: Array<string | number> = [];
  if (outcome) {
    where.push("outcome = ?");
    args.push(outcome);
  }
  if (action.trim()) {
    where.push("LOWER(action) LIKE ?");
    args.push(`%${action.trim().toLowerCase()}%`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT COUNT(*) as c FROM audit_logs ${whereSql}`).get(...args) as { c: number }).c;
  const items = db
    .prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY seq DESC LIMIT ? OFFSET ?`)
    .all(...args, pageSize, offset);
  return { items, total, page, pageSize };
}

export function recordImmutableBlockAttempt(
  actor: AuthenticatedActor,
  resourceType: "ledger_entry" | "game_round",
  resourceId: string,
  method: string,
  ipHash: string,
) {
  const db = getDb();
  logAuditEvent(db, {
    actorId: actor.id,
    actorRole: actor.role,
    sessionId: actor.sessionId,
    action: "IMMUTABLE_RECORD_MODIFICATION_BLOCKED",
    resourceType,
    resourceId,
    outcome: "DENIED",
    ipHash,
    after: { method },
  });
  emitSecurityAlert(db, {
    severity: "HIGH",
    alertType: "IMMUTABLE_RECORD_TAMPER_ATTEMPT",
    actorId: actor.id,
    ipHash,
    summary: `Operador ${actor.syntheticHandle} (${actor.role}) tentou ${method} em ${resourceType} (${resourceId}).`,
  });
}
