import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/security/argon2";
import { logAuditEvent } from "@/lib/security/audit";
import { randomTokenHex, type SessionContext, sha256Hex } from "@/lib/security/jwt";
import { checkRateLimit, recordRateLimitFailure } from "@/lib/security/rate-limit";
import { isAdminRole } from "@/lib/security/rbac";
import { ServiceError } from "@/lib/services/auth/session-tokens";
import type { Role, UserStatus } from "@/lib/types";

const testResetTokensByEmail = new Map<string, string>();

/** Disponível apenas em NODE_ENV=test para recuperar token gerado sem armazená-lo em claro no banco. */
export function consumeLastResetTokenForTest(email: string): string | null {
  if (process.env.NODE_ENV !== "test") return null;
  const key = email.trim().toLowerCase();
  const tok = testResetTokensByEmail.get(key) ?? null;
  testResetTokensByEmail.delete(key);
  return tok;
}

export function requestPasswordReset(
  emailInput: string,
  ipHash: string,
  context: SessionContext = "ADMIN",
): { accepted: true } {
  const db = getDb();
  const email = emailInput.trim().toLowerCase();
  const bucketKey = `pwreset:${ipHash}`;
  const limit = checkRateLimit(db, bucketKey);
  if (!limit.allowed) {
    throw new ServiceError(429, "RATE_LIMITED", "Muitas solicitações de recuperação.", {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }
  recordRateLimitFailure(db, bucketKey);

  const user = db.prepare("SELECT id, email, role, status FROM users WHERE email = ?").get(email) as
    | { id: string; email: string; role: Role; status: UserStatus }
    | undefined;

  const contextMatchesRole = user
    ? context === "PLAYER"
      ? !isAdminRole(user.role)
      : isAdminRole(user.role)
    : false;

  if (user && !contextMatchesRole) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "PASSWORD_RESET_CONTEXT_MISMATCH",
      resourceType: "user",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash,
      after: { requestedContext: context },
    });
  }

  if (user && contextMatchesRole && user.status !== "CLOSED") {
    const rawToken = randomTokenHex(32);
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

    runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at, requested_ip_hash)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(`pwr_${crypto.randomUUID()}`, user.id, tokenHash, expiresAt, now.toISOString(), ipHash);

      db.prepare(
        `INSERT INTO simulated_email_outbox (id, user_id, recipient_email, purpose, token_preview_ref, created_at)
         VALUES (?, ?, ?, 'PASSWORD_RESET', ?, ?)`,
      ).run(`eml_${crypto.randomUUID()}`, user.id, user.email, `redacted:${tokenHash.slice(0, 12)}`, now.toISOString());

      if (process.env.NODE_ENV === "test") {
        testResetTokensByEmail.set(user.email, rawToken);
      }

      logAuditEvent(db, {
        actorId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        resourceType: "user",
        resourceId: user.id,
        outcome: "SUCCESS",
        ipHash,
      });
    });
  }

  return { accepted: true };
}

export function confirmPasswordReset(rawToken: string, newPassword: string, ipHash: string): void {
  const db = getDb();
  const pwError = validatePasswordStrength(newPassword);
  if (pwError) {
    throw new ServiceError(400, "WEAK_PASSWORD", pwError);
  }

  const tokenHash = sha256Hex(rawToken);
  const nextHash = hashPassword(newPassword);

  const ok = runInTransaction(db, () => {
    const row = db
      .prepare("SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?")
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!row || row.used_at !== null || Date.parse(row.expires_at) <= Date.now()) {
      logAuditEvent(db, {
        action: "PASSWORD_RESET_FAILED",
        resourceType: "password_reset_token",
        outcome: "DENIED",
        ipHash,
      });
      return false;
    }

    const now = new Date().toISOString();
    const upd = db
      .prepare("UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL")
      .run(now, row.id);
    if (Number(upd.changes) !== 1) {
      return false;
    }

    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(nextHash, now, row.user_id);
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'PASSWORD_RESET', revoked_by = ? WHERE user_id = ?",
    ).run(now, row.user_id, row.user_id);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
      now,
      row.user_id,
    );

    logAuditEvent(db, {
      actorId: row.user_id,
      action: "PASSWORD_RESET_CONFIRMED",
      resourceType: "user",
      resourceId: row.user_id,
      outcome: "SUCCESS",
      ipHash,
    });
    return true;
  });

  if (!ok) {
    throw new ServiceError(
      400,
      "INVALID_OR_EXPIRED_RESET_TOKEN",
      "Token de redefinição inválido, expirado ou já utilizado.",
    );
  }
}

export function verifyPlaintextAgainstHash(plain: string, hash: string): boolean {
  return verifyPassword(plain, hash);
}
