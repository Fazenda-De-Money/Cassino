import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { hashPassword, validatePasswordStrength } from "../lib/security/argon2";
import { logAuditEvent } from "../lib/security/audit";
import { encryptMfaSecret } from "../lib/security/mfa-crypto";
import { buildOtpAuthUri, generateTotpSecret } from "../lib/security/totp";

/**
 * Provisionamento administrativo autorizado (F03-OPS-01, etapa 4), separado do seed sintético.
 * Cria apenas o PRIMEIRO SUPER_ADMIN de um banco sem operadores ativos: senha informada pelo
 * operador (política do PAM), MFA TOTP obrigatório desde a criação, sem senha padrão e com auditoria.
 * Demais operadores entram pelo fluxo maker-checker (USER_ROLE_CHANGE).
 */
export interface ProvisionAdminInput {
  email: string;
  displayName: string;
  password: string;
}

export class ProvisionAdminError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function provisionFirstSuperAdmin(db: DatabaseSync, input: ProvisionAdminInput): { userId: string; otpauthUri: string } {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProvisionAdminError("INVALID_EMAIL", "E-mail inválido.");
  if (displayName.length < 2) throw new ProvisionAdminError("INVALID_NAME", "Nome de exibição obrigatório.");
  const weak = validatePasswordStrength(input.password, [email, displayName]);
  if (weak) throw new ProvisionAdminError("WEAK_PASSWORD", weak);

  const userId = `usr_${crypto.randomUUID()}`;
  const totpSecret = generateTotpSecret();
  const encryptedMfaSecret = encryptMfaSecret(totpSecret, userId);
  const pwHash = hashPassword(input.password);
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE;");
  try {
    const operators = db
      .prepare("SELECT COUNT(*) AS total FROM users WHERE role <> 'PLAYER' AND status = 'ACTIVE'")
      .get() as { total: number };
    if (operators.total > 0) {
      throw new ProvisionAdminError(
        "ADMIN_ALREADY_PROVISIONED",
        "Já existe operador ativo: novos operadores exigem aprovação maker-checker.",
      );
    }
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
      throw new ProvisionAdminError("EMAIL_IN_USE", "E-mail já cadastrado.");
    }
    db.prepare(
      `INSERT INTO users (
        id, email, synthetic_handle, display_name, password_hash, role, status,
        mfa_enabled, mfa_secret_enc, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'SUPER_ADMIN', 'ACTIVE', 1, ?, ?, ?)`,
    ).run(userId, email, `op_${userId.slice(4, 16)}`, displayName, pwHash, encryptedMfaSecret, now, now);
    logAuditEvent(db, {
      actorId: null,
      actorRole: "SYSTEM_PROVISIONER",
      action: "ADMIN_FIRST_SUPER_ADMIN_PROVISIONED",
      resourceType: "user",
      resourceId: userId,
      outcome: "SUCCESS",
      after: { role: "SUPER_ADMIN", mfaEnabled: true },
    });
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return { userId, otpauthUri: buildOtpAuthUri(totpSecret, email) };
}
