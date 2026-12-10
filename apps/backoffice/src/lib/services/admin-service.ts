import { getDb, runInTransaction } from "@/db";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { ROLE_HIERARCHY } from "@/lib/security/rbac";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor, Role } from "@/lib/types";

type UserSortKey =
  | "created_at_ASC"
  | "created_at_DESC"
  | "email_ASC"
  | "email_DESC"
  | "role_ASC"
  | "role_DESC"
  | "status_ASC"
  | "status_DESC"
  | "risk_score_ASC"
  | "risk_score_DESC";

const USER_SORT_SQL: Record<UserSortKey, string> = {
  created_at_ASC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.created_at ASC LIMIT ? OFFSET ?",
  created_at_DESC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.created_at DESC LIMIT ? OFFSET ?",
  email_ASC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.email ASC LIMIT ? OFFSET ?",
  email_DESC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.email DESC LIMIT ? OFFSET ?",
  role_ASC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.role ASC LIMIT ? OFFSET ?",
  role_DESC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.role DESC LIMIT ? OFFSET ?",
  status_ASC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.status ASC LIMIT ? OFFSET ?",
  status_DESC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY u.status DESC LIMIT ? OFFSET ?",
  risk_score_ASC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY v.risk_score ASC LIMIT ? OFFSET ?",
  risk_score_DESC:
    "SELECT u.id, u.email, u.synthetic_handle, u.display_name, u.role, u.status, u.mfa_enabled, u.region_code, u.created_at, v.kyc_status, v.age_status, v.eligibility_status, v.risk_score, v.risk_tier, w.available_credits, rw.points_balance FROM users u JOIN user_verifications v ON v.user_id = u.id LEFT JOIN virtual_wallets w ON w.user_id = u.id LEFT JOIN reward_wallets rw ON rw.user_id = u.id WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?) AND (? = '' OR u.role = ?) AND (? = '' OR u.status = ?) ORDER BY v.risk_score DESC LIMIT ? OFFSET ?",
};

const VALID_SORT_FIELDS = new Set(["created_at", "email", "role", "status", "risk_score"]);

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

export function maskEmailServer(email: string): string {
  const atIdx = email.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  if (!domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function maskEmailRow<T extends Record<string, unknown> & { email?: string }>(row: T) {
  return {
    ...row,
    email: maskEmailServer(String(row.email ?? "")),
    email_masked: true as const,
  };
}

export function listUsersAdmin(params: {
  search?: string;
  role?: string;
  status?: string;
  sortBy?: string;
  sortDir?: string;
  page?: number;
  pageSize?: number;
  revealEmail?: boolean;
}) {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(params.page, params.pageSize, 50);
  const revealEmail = Boolean(params.revealEmail);

  const searchRaw = params.search?.trim().toLowerCase() ?? "";
  const q = `%${searchRaw}%`;
  const roleVal = params.role?.trim() ?? "";
  const statusVal = params.status?.trim() ?? "";
  const sortField = VALID_SORT_FIELDS.has(params.sortBy ?? "") ? (params.sortBy as string) : "created_at";
  const sortDir = params.sortDir?.toUpperCase() === "ASC" ? "ASC" : "DESC";
  const sortSql = USER_SORT_SQL[`${sortField}_${sortDir}` as UserSortKey];
  const filterArgs = [searchRaw, q, q, q, roleVal, roleVal, statusVal, statusVal];

  const total = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM users u
         JOIN user_verifications v ON v.user_id = u.id
         WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ? OR LOWER(u.display_name) LIKE ?)
           AND (? = '' OR u.role = ?)
           AND (? = '' OR u.status = ?)`,
      )
      .get(...filterArgs) as { c: number }
  ).c;

  const rawItems = db.prepare(sortSql).all(...filterArgs, pageSize, offset) as Array<
    Record<string, unknown> & { email?: string }
  >;
  const items = rawItems.map((row) => ({
    ...row,
    email: revealEmail ? String(row.email ?? "") : maskEmailServer(String(row.email ?? "")),
    email_masked: !revealEmail,
  }));

  return { items, total, page, pageSize };
}

export function getUserDetailAdmin(userId: string, options: { revealEmail?: boolean } = {}) {
  const db = getDb();
  const revealEmail = Boolean(options.revealEmail);
  const rawUser = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, role, status, declared_birth_year,
              region_code, locale, timezone, mfa_enabled, suspended_until, self_excluded_until, closed_at, created_at
       FROM users WHERE id = ?`,
    )
    .get(userId) as (Record<string, unknown> & { email?: string }) | undefined;
  if (!rawUser) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
  const user = {
    ...rawUser,
    email: revealEmail ? String(rawUser.email ?? "") : maskEmailServer(String(rawUser.email ?? "")),
    email_masked: !revealEmail,
  };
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
  if (targetUserId === actor.id) {
    throw new ServiceError(
      403,
      "SELF_REVIEW_FORBIDDEN",
      "Operador não pode revisar a própria verificação ou score de risco.",
    );
  }
  const db = getDb();
  const justification = assertSafeText(input.justification, "justification");
  const riskTier = input.riskScore >= 75 ? "CRITICAL" : input.riskScore >= 50 ? "HIGH" : input.riskScore >= 25 ? "MEDIUM" : "LOW";
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    const target = db.prepare("SELECT role, status FROM users WHERE id = ?").get(targetUserId) as
      | { role: Role; status: string }
      | undefined;
    if (!target) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
    if (target.status === "CLOSED") {
      throw new ServiceError(409, "ACCOUNT_CLOSED_IMMUTABLE", "Contas encerradas são imutáveis para revisão de verificação.");
    }
    if (ROLE_HIERARCHY[actor.role] < ROLE_HIERARCHY[target.role]) {
      throw new ServiceError(
        403,
        "ROLE_HIERARCHY_VIOLATION",
        "Hierarquia insuficiente para revisar verificação de operador superior.",
      );
    }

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
  const searchRaw = search.trim().toLowerCase();
  const q = `%${searchRaw}%`;
  const total = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM virtual_wallets w
         JOIN users u ON u.id = w.user_id
         WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ?)`,
      )
      .get(searchRaw, q, q) as { c: number }
  ).c;
  const rawItems = db
    .prepare(
      `SELECT w.*, u.email, u.synthetic_handle, u.status as user_status, COALESCE(rw.points_balance, 0) as reward_points
       FROM virtual_wallets w
       JOIN users u ON u.id = w.user_id
       LEFT JOIN reward_wallets rw ON rw.user_id = w.user_id
       WHERE (? = '' OR LOWER(u.email) LIKE ? OR LOWER(u.synthetic_handle) LIKE ?)
       ORDER BY w.updated_at DESC LIMIT ? OFFSET ?`,
    )
    .all(searchRaw, q, q, pageSize, offset) as Array<Record<string, unknown> & { email?: string }>;
  return { items: rawItems.map(maskEmailRow), total, page, pageSize };
}

export function listTransactionsAdmin(rawPage = 1, rawPageSize = 20, entryType = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const cleanType = entryType.trim();
  const total = (
    db.prepare("SELECT COUNT(*) as c FROM ledger_entries l WHERE (? = '' OR l.entry_type = ?)").get(cleanType, cleanType) as {
      c: number;
    }
  ).c;
  const rawItems = db
    .prepare(
      `SELECT l.*, u.synthetic_handle, u.email
       FROM ledger_entries l JOIN users u ON u.id = l.user_id
       WHERE (? = '' OR l.entry_type = ?) ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(cleanType, cleanType, pageSize, offset) as Array<Record<string, unknown> & { email?: string }>;
  return { items: rawItems.map(maskEmailRow), total, page, pageSize };
}

export function listRoundsAdmin(rawPage = 1, rawPageSize = 20, outcome = "") {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const cleanOutcome = outcome.trim();
  const total = (
    db.prepare("SELECT COUNT(*) as c FROM game_rounds g WHERE (? = '' OR g.outcome = ?)").get(cleanOutcome, cleanOutcome) as {
      c: number;
    }
  ).c;
  const rawItems = db
    .prepare(
      `SELECT g.*, u.synthetic_handle, u.email
       FROM game_rounds g JOIN users u ON u.id = g.user_id
       WHERE (? = '' OR g.outcome = ?) ORDER BY g.settled_at DESC LIMIT ? OFFSET ?`,
    )
    .all(cleanOutcome, cleanOutcome, pageSize, offset) as Array<Record<string, unknown> & { email?: string }>;
  return { items: rawItems.map(maskEmailRow), total, page, pageSize };
}

export function listSessionsAdmin(rawPage = 1, rawPageSize = 25, onlyActive = false) {
  const db = getDb();
  const { page, pageSize, offset } = sanitizePagination(rawPage, rawPageSize, 50);
  const now = new Date().toISOString();
  const activeFlag = onlyActive ? 1 : 0;
  const total = (
    db
      .prepare("SELECT COUNT(*) as c FROM sessions s WHERE (? = 0 OR (s.revoked_at IS NULL AND s.expires_at > ?))")
      .get(activeFlag, now) as { c: number }
  ).c;
  const rawItems = db
    .prepare(
      `SELECT s.id, s.user_id, s.family_id, s.generation, s.mfa_verified, s.ip_hash, s.user_agent_label,
              s.created_at, s.last_active_at, s.idle_expires_at, s.expires_at, s.revoked_at, s.revoked_reason,
              u.email, u.synthetic_handle, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE (? = 0 OR (s.revoked_at IS NULL AND s.expires_at > ?)) ORDER BY s.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(activeFlag, now, pageSize, offset) as Array<Record<string, unknown> & { email?: string }>;
  return { items: rawItems.map(maskEmailRow), total, page, pageSize };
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
  const cleanStatus = status.trim();
  const total = (
    db.prepare("SELECT COUNT(*) as c FROM security_alerts WHERE (? = '' OR status = ?)").get(cleanStatus, cleanStatus) as {
      c: number;
    }
  ).c;
  const items = db
    .prepare("SELECT * FROM security_alerts WHERE (? = '' OR status = ?) ORDER BY created_at DESC LIMIT ? OFFSET ?")
    .all(cleanStatus, cleanStatus, pageSize, offset);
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
  const outcomeVal = outcome.trim();
  const actionVal = action.trim().toLowerCase();
  const actionLike = `%${actionVal}%`;
  const total = (
    db
      .prepare("SELECT COUNT(*) as c FROM audit_logs WHERE (? = '' OR outcome = ?) AND (? = '' OR LOWER(action) LIKE ?)")
      .get(outcomeVal, outcomeVal, actionVal, actionLike) as { c: number }
  ).c;
  const items = db
    .prepare(
      "SELECT * FROM audit_logs WHERE (? = '' OR outcome = ?) AND (? = '' OR LOWER(action) LIKE ?) ORDER BY seq DESC LIMIT ? OFFSET ?",
    )
    .all(outcomeVal, outcomeVal, actionVal, actionLike, pageSize, offset);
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
