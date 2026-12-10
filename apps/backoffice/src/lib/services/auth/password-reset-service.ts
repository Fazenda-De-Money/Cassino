import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/security/argon2";
import { logAuditEvent } from "@/lib/security/audit";
import { randomTokenHex, type SessionContext, sha256Hex } from "@/lib/security/jwt";
import { checkRateLimit, recordRateLimitFailure } from "@/lib/security/rate-limit";
import { isAdminRole } from "@/lib/security/rbac";
import { resolveLocalSmtpConfig, sendLocalSmtpMail } from "@/lib/services/auth/smtp-client";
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

function issuePasswordResetInternal(
  emailInput: string,
  ipHash: string,
  context: SessionContext = "ADMIN",
): { accepted: true; recipientEmail?: string; rawToken?: string; userId?: string } {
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
      // Revoga tokens pendentes anteriores do mesmo titular antes de emitir um novo.
      db.prepare("UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL").run(
        now.toISOString(),
        user.id,
      );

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

    return { accepted: true, recipientEmail: user.email, rawToken, userId: user.id };
  }

  return { accepted: true };
}

export function requestPasswordReset(
  emailInput: string,
  ipHash: string,
  context: SessionContext = "ADMIN",
): { accepted: true } {
  issuePasswordResetInternal(emailInput, ipHash, context);
  return { accepted: true };
}

export async function requestPasswordResetWithSmtp(
  emailInput: string,
  ipHash: string,
  context: SessionContext = "ADMIN",
  originBase?: string,
): Promise<{ accepted: true; delivery: "SIMULATED_OUTBOX" | "LOCAL_SMTP" | "LOCAL_SMTP_FAILED" | "IGNORED" }> {
  const issued = issuePasswordResetInternal(emailInput, ipHash, context);
  if (!issued.rawToken || !issued.recipientEmail || !issued.userId) {
    return { accepted: true, delivery: "IGNORED" };
  }
  const smtpCfg = resolveLocalSmtpConfig();
  if (!smtpCfg) {
    return { accepted: true, delivery: "SIMULATED_OUTBOX" };
  }
  const base = (
    originBase ||
    (context === "PLAYER" ? process.env.PLAYER_FRONTEND_BASE_URL : process.env.BACKOFFICE_BASE_URL) ||
    "http://127.0.0.1:4222"
  ).replace(/\/+$/, "");
  const resetUrl = `${base}/recover?token=${encodeURIComponent(issued.rawToken)}`;
  try {
    await sendLocalSmtpMail(smtpCfg, {
      to: issued.recipientEmail,
      subject: "[Esmeralda Bet Homologação] Redefinição de senha (ambiente local)",
      text: [
        "Você solicitou a redefinição de senha no ambiente demonstrativo local da Esmeralda Bet.",
        "",
        `Acesse o link válido por 15 minutos (uso único): ${resetUrl}`,
        "",
        "Se você não solicitou, ignore esta mensagem. Nenhuma operação com dinheiro real é realizada aqui.",
      ].join("\n"),
    });
    return { accepted: true, delivery: "LOCAL_SMTP" };
  } catch (err) {
    // Falha de transporte nunca vaza token nem enumera contas na resposta HTTP.
    const db = getDb();
    logAuditEvent(db, {
      actorId: issued.userId,
      action: "PASSWORD_RESET_DELIVERY_FAILED",
      resourceType: "user",
      resourceId: issued.userId,
      outcome: "ERROR",
      ipHash,
      after: { reason: err instanceof Error ? err.message.slice(0, 80) : "SMTP_ERROR" },
    });
    return { accepted: true, delivery: "LOCAL_SMTP_FAILED" };
  }
}

export function revokePendingPasswordResetTokens(userId: string, actorId: string, ipHash: string): number {
  const db = getDb();
  const now = new Date().toISOString();
  return runInTransaction(db, () => {
    const res = db
      .prepare("UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL")
      .run(now, userId);
    const revoked = Number(res.changes);
    logAuditEvent(db, {
      actorId,
      action: "PASSWORD_RESET_REVOKED",
      resourceType: "user",
      resourceId: userId,
      outcome: "SUCCESS",
      ipHash,
      after: { revokedCount: revoked },
    });
    return revoked;
  });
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
