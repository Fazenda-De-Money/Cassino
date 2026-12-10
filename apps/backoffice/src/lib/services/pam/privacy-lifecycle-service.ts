import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb, runInTransaction } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth/session-tokens";
import type { AuthenticatedActor, UserStatus } from "@/lib/types";

export const RETENTION_CLASSIFICATION = {
  operationalPurgeEligible: [
    { table: "sessions", windowDays: 90, criteria: "revoked_at IS NOT NULL OR expires_at < cutoff" },
    { table: "password_reset_tokens", windowDays: 7, criteria: "used_at IS NOT NULL OR expires_at < cutoff" },
    { table: "simulated_email_outbox", windowDays: 30, criteria: "created_at < cutoff" },
    { table: "webauthn_challenges", windowDays: 1, criteria: "used_at IS NOT NULL OR expires_at < cutoff" },
    { table: "rate_limit_buckets", windowDays: 7, criteria: "window_started_at < cutoff" },
  ],
  mandatoryRetentionProtected: ["audit_logs", "ledger_entries", "game_rounds", "reconciliation_reports", "approval_requests"],
} as const;

export function exportPlayerDataSubjectBundle(actor: AuthenticatedActor, ipHash: string) {
  const db = getDb();
  const profile = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, role, status, declared_birth_year,
              region_code, locale, timezone, mfa_enabled, suspended_until, self_excluded_until,
              closed_at, created_at, updated_at
       FROM users WHERE id = ?`,
    )
    .get(actor.id) as Record<string, unknown> | undefined;
  if (!profile) throw new ServiceError(404, "USER_NOT_FOUND", "Titular não encontrado.");

  const privacySettings = db.prepare("SELECT * FROM user_privacy_settings WHERE user_id = ?").get(actor.id);
  const limits = db.prepare("SELECT * FROM user_limits WHERE user_id = ?").get(actor.id);
  const verification = db
    .prepare("SELECT kyc_status, age_status, eligibility_status, risk_tier, updated_at FROM user_verifications WHERE user_id = ?")
    .get(actor.id);
  const sessions = db
    .prepare("SELECT id, session_scope, mfa_verified, user_agent_label, created_at, last_active_at, expires_at, revoked_at FROM sessions WHERE user_id = ?")
    .all(actor.id);
  const wallet = db.prepare("SELECT id, currency, available_credits, locked_credits, updated_at FROM virtual_wallets WHERE user_id = ?").get(actor.id);
  const ledgerEntries = db
    .prepare("SELECT id, entry_type, amount_credits, balance_after, status, reference_id, created_at FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 200")
    .all(actor.id);
  const gameRounds = db
    .prepare("SELECT id, game_code, game_name, wager_credits, payout_credits, outcome, settled_at FROM game_rounds WHERE user_id = ? ORDER BY settled_at DESC LIMIT 200")
    .all(actor.id);
  const auditEvents = db
    .prepare("SELECT id, created_at, action, resource_type, outcome FROM audit_logs WHERE actor_id = ? ORDER BY seq DESC LIMIT 100")
    .all(actor.id);

  logAuditEvent(db, {
    actorId: actor.id,
    actorRole: actor.role,
    sessionId: actor.sessionId,
    action: "PAM_DATA_EXPORTED",
    resourceType: "user",
    resourceId: actor.id,
    outcome: "SUCCESS",
    ipHash,
  });

  return {
    exportedAt: new Date().toISOString(),
    syntheticOnly: true,
    subject: profile,
    privacySettings,
    limits,
    verification,
    sessions,
    wallet,
    ledgerEntries,
    gameRounds,
    auditEvents,
    retentionClassification: RETENTION_CLASSIFICATION,
  };
}

export function anonymizeClosedAccount(
  adminActor: AuthenticatedActor,
  targetUserId: string,
  justification: string,
  ipHash: string,
) {
  const db = getDb();
  const safeJustification = assertSafeText(justification, "justification");
  if (safeJustification.length < 10) {
    throw new ServiceError(400, "INVALID_JUSTIFICATION", "Justificativa deve possuir ao menos 10 caracteres.");
  }
  if (targetUserId === adminActor.id) {
    throw new ServiceError(400, "SELF_ANONYMIZE_FORBIDDEN", "Operador não pode anonimizar a própria conta.");
  }

  const target = db.prepare("SELECT id, role, status, closed_at FROM users WHERE id = ?").get(targetUserId) as
    | { id: string; role: string; status: UserStatus; closed_at: string | null }
    | undefined;
  if (!target) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário alvo não encontrado.");
  if (target.status !== "CLOSED") {
    throw new ServiceError(409, "ACCOUNT_NOT_CLOSED", "Anonimização permitida somente para contas em estado CLOSED.");
  }

  const now = new Date().toISOString();
  const anonSuffix = crypto.randomBytes(6).toString("hex");
  const anonEmail = `anon+${anonSuffix}@erased.igaming.test`;
  const anonHandle = `anon_${anonSuffix}`;

  return runInTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET email = ?, synthetic_handle = ?, display_name = 'Titular Anonimizado',
           declared_birth_year = 0, mfa_enabled = 0, mfa_secret_enc = NULL, mfa_last_step = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(anonEmail, anonHandle, now, targetUserId);
    db.prepare("DELETE FROM simulated_email_outbox WHERE user_id = ?").run(targetUserId);
    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(targetUserId);
    db.prepare("DELETE FROM webauthn_challenges WHERE user_id = ?").run(targetUserId);
    db.prepare("UPDATE admin_webauthn_credentials SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(now, targetUserId);
    db.prepare("UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, 'PRIVACY_ANONYMIZED') WHERE user_id = ?").run(now, targetUserId);

    // ledger_entries, game_rounds e audit_logs permanecem preservados (retenção obrigatória).
    logAuditEvent(db, {
      actorId: adminActor.id,
      actorRole: adminActor.role,
      sessionId: adminActor.sessionId,
      action: "ADMIN_PRIVACY_ANONYMIZED",
      resourceType: "user",
      resourceId: targetUserId,
      outcome: "SUCCESS",
      justification: safeJustification,
      ipHash,
      after: { anonymizeHandle: anonHandle, mandatoryLedgersPreserved: true },
    });

    return { userId: targetUserId, anonymizedHandle: anonHandle, anonymizedAt: now, mandatoryRecordsPreserved: true };
  });
}

export function previewRetentionPolicy(db: DatabaseSync = getDb(), referenceDateIso = new Date().toISOString()) {
  const refMs = Date.parse(referenceDateIso);
  if (!Number.isFinite(refMs)) throw new ServiceError(400, "INVALID_DATE", "Data de referência inválida.");
  const cutoff = (days: number) => new Date(refMs - days * 86_400_000).toISOString();
  const count = (sql: string, ...args: string[]) => Number((db.prepare(sql).get(...args) as { c: number }).c);

  return {
    dryRun: true,
    automaticDeletionEnabled: false,
    referenceDate: new Date(refMs).toISOString(),
    operationalCandidates: [
      { table: "sessions", windowDays: 90, eligibleRows: count("SELECT COUNT(*) c FROM sessions WHERE (revoked_at IS NOT NULL AND revoked_at < ?) OR expires_at < ?", cutoff(90), cutoff(90)) },
      { table: "password_reset_tokens", windowDays: 7, eligibleRows: count("SELECT COUNT(*) c FROM password_reset_tokens WHERE created_at < ?", cutoff(7)) },
      { table: "simulated_email_outbox", windowDays: 30, eligibleRows: count("SELECT COUNT(*) c FROM simulated_email_outbox WHERE created_at < ?", cutoff(30)) },
      { table: "webauthn_challenges", windowDays: 1, eligibleRows: count("SELECT COUNT(*) c FROM webauthn_challenges WHERE created_at < ?", cutoff(1)) },
      { table: "rate_limit_buckets", windowDays: 7, eligibleRows: count("SELECT COUNT(*) c FROM rate_limit_buckets WHERE window_started_at < ?", cutoff(7)) },
    ],
    mandatoryProtected: RETENTION_CLASSIFICATION.mandatoryRetentionProtected.map((table) => ({
      table,
      status: "PROTECTED_MANDATORY_RETENTION",
      totalRows: count(`SELECT COUNT(*) c FROM ${table}`),
    })),
  };
}
