import { getDb, runInTransaction } from "@/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/security/argon2";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { decryptMfaSecret, encryptMfaSecret } from "@/lib/security/mfa-crypto";
import { assertSafeText } from "@/lib/security/sanitize";
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from "@/lib/security/totp";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor } from "@/lib/types";

export function getPlayerProfile(userId: string) {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, role, status,
              declared_birth_year, region_code, locale, timezone, mfa_enabled,
              suspended_until, self_excluded_until, created_at, updated_at
       FROM users WHERE id = ?`,
    )
    .get(userId) as (Record<string, unknown> & { declared_birth_year: number }) | undefined;
  if (!user) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
  return {
    ...user,
    declared_birth_year: user.declared_birth_year >= 1920 ? user.declared_birth_year : null,
  };
}

export function updatePlayerProfile(
  actor: AuthenticatedActor,
  input: { displayName?: string; locale?: string; timezone?: string; regionCode?: string; declaredBirthYear?: number },
  ipHash: string,
) {
  const db = getDb();
  const current = db
    .prepare("SELECT display_name, locale, timezone, region_code, declared_birth_year FROM users WHERE id = ?")
    .get(actor.id) as
    | { display_name: string; locale: string; timezone: string; region_code: string; declared_birth_year: number }
    | undefined;
  if (!current) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");

  if (input.declaredBirthYear !== undefined) {
    const currentYear = new Date().getUTCFullYear();
    if (
      input.declaredBirthYear < 1920 ||
      input.declaredBirthYear > currentYear ||
      currentYear - input.declaredBirthYear < 18
    ) {
      throw new ServiceError(400, "UNDERAGE_RESTRICTED", "Acesso restrito a maiores de 18 anos.");
    }
    if (current.declared_birth_year >= 1920 && input.declaredBirthYear !== current.declared_birth_year) {
      throw new ServiceError(409, "BIRTH_YEAR_ALREADY_CONFIRMED", "Ano de nascimento já confirmado nesta conta.");
    }
  }

  const nextName = input.displayName !== undefined ? assertSafeText(input.displayName, "displayName") : current.display_name;
  const nextLocale = input.locale ?? current.locale;
  const nextTz = input.timezone ?? current.timezone;
  const nextRegion = input.regionCode ?? current.region_code;
  const nextBirthYear = input.declaredBirthYear ?? current.declared_birth_year;
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      "UPDATE users SET display_name = ?, locale = ?, timezone = ?, region_code = ?, declared_birth_year = ?, updated_at = ? WHERE id = ?",
    ).run(nextName, nextLocale, nextTz, nextRegion, nextBirthYear, now, actor.id);

    if (input.declaredBirthYear !== undefined && current.declared_birth_year < 1920) {
      db.prepare(
        "UPDATE user_verifications SET age_status = 'VERIFIED_18_PLUS', updated_at = ? WHERE user_id = ? AND age_status = 'PENDING'",
      ).run(now, actor.id);
    }

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_PROFILE_UPDATED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      before: current,
      after: {
        displayName: nextName,
        locale: nextLocale,
        timezone: nextTz,
        regionCode: nextRegion,
        declaredBirthYear: nextBirthYear > 0 ? nextBirthYear : null,
      },
    });
  });

  return getPlayerProfile(actor.id);
}

export function changeOwnPassword(
  actor: AuthenticatedActor,
  currentPassword: string,
  newPassword: string,
  ipHash: string,
): void {
  const db = getDb();
  const user = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(actor.id) as
    | { password_hash: string }
    | undefined;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    throw new ServiceError(401, "INVALID_CURRENT_PASSWORD", "Senha atual incorreta.");
  }
  const pwErr = validatePasswordStrength(newPassword, [actor.email, actor.displayName, actor.syntheticHandle]);
  if (pwErr) throw new ServiceError(400, "WEAK_PASSWORD", pwErr);

  const nextHash = hashPassword(newPassword);
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(nextHash, now, actor.id);
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'PASSWORD_CHANGED', revoked_by = ? WHERE user_id = ? AND id != ?",
    ).run(now, actor.id, actor.id, actor.sessionId);
    db.prepare(
      "UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ? AND session_id != ?",
    ).run(now, actor.id, actor.sessionId);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_PASSWORD_CHANGED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });
}

export function listOwnSessions(userId: string, currentSessionId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, family_id, generation, mfa_verified, ip_hash, user_agent_label,
              created_at, last_active_at, idle_expires_at, expires_at, revoked_at, revoked_reason
       FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r, isCurrent: r.id === currentSessionId }));
}

export function revokeOwnSession(actor: AuthenticatedActor, targetSessionId: string, ipHash: string): void {
  const db = getDb();
  const ses = db.prepare("SELECT id, user_id, revoked_at FROM sessions WHERE id = ?").get(targetSessionId) as
    | { id: string; user_id: string; revoked_at: string | null }
    | undefined;

  if (!ses) throw new ServiceError(404, "SESSION_NOT_FOUND", "Sessão não encontrada.");
  if (ses.user_id !== actor.id) {
    emitSecurityAlert(db, {
      severity: "HIGH",
      alertType: "BOLA_IDOR_ATTEMPT",
      userId: ses.user_id,
      actorId: actor.id,
      ipHash,
      summary: `Tentativa de revogar sessão de outro usuário (${targetSessionId}).`,
    });
    throw new ServiceError(403, "BOLA_ACCESS_DENIED", "Não é permitido revogar sessão de terceiros.");
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'REVOKED_BY_OWNER', revoked_by = ? WHERE id = ?",
    ).run(now, actor.id, targetSessionId);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE session_id = ?").run(
      now,
      targetSessionId,
    );
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_SESSION_REVOKED",
      resourceType: "session",
      resourceId: targetSessionId,
      outcome: "SUCCESS",
      ipHash,
    });
  });
}

export function revokeAllOtherOwnSessions(actor: AuthenticatedActor, ipHash: string): number {
  const db = getDb();
  const now = new Date().toISOString();
  return runInTransaction(db, () => {
    const res = db
      .prepare(
        "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'REVOKE_ALL_OTHERS', revoked_by = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL",
      )
      .run(now, actor.id, actor.id, actor.sessionId);
    db.prepare(
      "UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ? AND session_id != ?",
    ).run(now, actor.id, actor.sessionId);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_SESSIONS_REVOKE_ALL",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      after: { revokedCount: res.changes },
    });
    return Number(res.changes);
  });
}

export function setupMfaSecret(actor: AuthenticatedActor, ipHash: string) {
  const db = getDb();
  const current = db.prepare("SELECT mfa_enabled FROM users WHERE id = ?").get(actor.id) as
    | { mfa_enabled: number }
    | undefined;
  if (current?.mfa_enabled === 1) {
    throw new ServiceError(
      409,
      "MFA_ALREADY_ENABLED",
      "Desative o MFA atual com senha e código TOTP antes de gerar novo segredo.",
    );
  }
  const secret = generateTotpSecret();
  const encryptedSecret = encryptMfaSecret(secret, actor.id);
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare("UPDATE users SET mfa_secret_enc = ?, updated_at = ? WHERE id = ?").run(encryptedSecret, now, actor.id);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_MFA_SETUP_INITIATED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });
  return { secret, otpauthUri: buildOtpAuthUri(secret, actor.email) };
}

export function enableMfa(actor: AuthenticatedActor, code: string, ipHash: string): void {
  const db = getDb();
  const row = db.prepare("SELECT mfa_secret_enc, mfa_last_step FROM users WHERE id = ?").get(actor.id) as
    | { mfa_secret_enc: string | null; mfa_last_step: number | null }
    | undefined;
  if (!row?.mfa_secret_enc) {
    throw new ServiceError(400, "MFA_NOT_INITIALIZED", "Gere o segredo TOTP antes de ativar o MFA.");
  }
  const { secret: plainSecret } = decryptMfaSecret(row.mfa_secret_enc, actor.id);
  const check = verifyTotpCode(plainSecret, code, row.mfa_last_step);
  if (!check.valid || check.matchedStep === null) {
    throw new ServiceError(400, "INVALID_MFA_CODE", "Código TOTP inválido.");
  }
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare("UPDATE users SET mfa_enabled = 1, mfa_last_step = ?, updated_at = ? WHERE id = ?").run(
      check.matchedStep,
      now,
      actor.id,
    );
    db.prepare("UPDATE sessions SET mfa_verified = 1 WHERE id = ?").run(actor.sessionId);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_MFA_ENABLED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });
}

export function disableMfa(actor: AuthenticatedActor, currentPassword: string, code: string, ipHash: string): void {
  const db = getDb();
  const row = db
    .prepare("SELECT password_hash, mfa_enabled, mfa_secret_enc, mfa_last_step FROM users WHERE id = ?")
    .get(actor.id) as
    | { password_hash: string; mfa_enabled: number; mfa_secret_enc: string | null; mfa_last_step: number | null }
    | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw new ServiceError(401, "INVALID_CURRENT_PASSWORD", "Senha atual incorreta.");
  }
  if (row.mfa_enabled !== 1 || !row.mfa_secret_enc) {
    throw new ServiceError(400, "MFA_NOT_ACTIVE", "MFA não está ativo.");
  }
  const { secret: plainSecret } = decryptMfaSecret(row.mfa_secret_enc, actor.id);
  const check = verifyTotpCode(plainSecret, code, row.mfa_last_step);
  if (!check.valid) {
    throw new ServiceError(401, "INVALID_MFA_CODE", "Código TOTP inválido.");
  }
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      "UPDATE users SET mfa_enabled = 0, mfa_secret_enc = NULL, mfa_last_step = NULL, updated_at = ? WHERE id = ?",
    ).run(now, actor.id);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_MFA_DISABLED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });
}
