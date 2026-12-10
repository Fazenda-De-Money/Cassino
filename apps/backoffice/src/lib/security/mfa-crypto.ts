import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { logAuditEvent } from "./audit";

const CIPHER_PREFIX = "enc:v1:";
const KEY_ID_REGEX = /^[a-zA-Z0-9_-]{1,32}$/;
const NON_PROD_DEV_KEY = crypto.createHash("sha256").update("core-zero-dev-test-only-mfa-wrapping-slot").digest();

export class MfaCryptoError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface MfaKeyRing {
  activeKeyId: string;
  keys: Map<string, Buffer>;
}

function decodeKeyMaterial(raw: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return Buffer.from(trimmed, "hex");
  const buf = Buffer.from(trimmed, "base64url");
  if (buf.length === 32) return buf;
  const std = Buffer.from(trimmed, "base64");
  if (std.length === 32) return std;
  throw new MfaCryptoError("INVALID_MFA_KEY_CONFIG", "Chave de criptografia MFA deve ter exatamente 32 bytes (256 bits).");
}

export function parseMfaKeyRing(env: NodeJS.ProcessEnv = process.env): MfaKeyRing {
  const keys = new Map<string, Buffer>();
  const multi = (env.IGC_MFA_ENCRYPTION_KEYS ?? "").trim();
  if (multi) {
    for (const entry of multi.split(",")) {
      const idx = entry.indexOf(":");
      if (idx <= 0) throw new MfaCryptoError("INVALID_MFA_KEY_CONFIG", "Formato inválido em IGC_MFA_ENCRYPTION_KEYS (esperado keyId:material).");
      const keyId = entry.slice(0, idx).trim();
      const material = entry.slice(idx + 1).trim();
      if (!KEY_ID_REGEX.test(keyId)) throw new MfaCryptoError("INVALID_MFA_KEY_CONFIG", "Identificador keyId MFA inválido.");
      keys.set(keyId, decodeKeyMaterial(material));
    }
  } else if ((env.IGC_MFA_ENCRYPTION_KEY ?? "").trim()) {
    keys.set("v1", decodeKeyMaterial(env.IGC_MFA_ENCRYPTION_KEY!));
  }

  if (keys.size === 0) {
    if (env.NODE_ENV === "production" || env.IGC_MFA_REQUIRE_KEY === "true") {
      throw new MfaCryptoError("MFA_ENCRYPTION_KEY_REQUIRED", "Chave externa de criptografia MFA obrigatória em produção.");
    }
    return { activeKeyId: "dev-local", keys: new Map([["dev-local", NON_PROD_DEV_KEY]]) };
  }

  const configuredActive = (env.IGC_MFA_ACTIVE_KEY_ID ?? "").trim();
  const activeKeyId = configuredActive || keys.keys().next().value!;
  if (!keys.has(activeKeyId)) {
    throw new MfaCryptoError("INVALID_MFA_KEY_CONFIG", "IGC_MFA_ACTIVE_KEY_ID não corresponde a nenhuma chave configurada.");
  }
  return { activeKeyId, keys };
}

function buildAad(userId: string): Buffer {
  if (!userId.trim()) throw new MfaCryptoError("INVALID_MFA_AAD", "Identificador de usuário obrigatório para AAD MFA.");
  return Buffer.from(`core-zero:mfa-totp:v1:${userId}`, "utf8");
}

export function isEncryptedMfaSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(CIPHER_PREFIX);
}

export function encryptMfaSecret(plainSecret: string, userId: string, env: NodeJS.ProcessEnv = process.env): string {
  const { activeKeyId, keys } = parseMfaKeyRing(env);
  const key = keys.get(activeKeyId)!;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(buildAad(userId));
  const ct = Buffer.concat([cipher.update(plainSecret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}${activeKeyId}:${iv.toString("base64url")}:${tag.toString("base64url")}:${ct.toString("base64url")}`;
}

export function decryptMfaSecret(
  stored: string,
  userId: string,
  options: { allowLegacyPlaintext?: boolean; env?: NodeJS.ProcessEnv } = {},
): { secret: string; keyId: string; isLegacyPlaintext: boolean } {
  if (!isEncryptedMfaSecret(stored)) {
    if (options.allowLegacyPlaintext) {
      return { secret: stored, keyId: "legacy-plaintext", isLegacyPlaintext: true };
    }
    throw new MfaCryptoError("LEGACY_PLAINTEXT_MFA_FORBIDDEN", "Material MFA sem envelope criptográfico autenticado; migração exigida.");
  }

  const rest = stored.slice(CIPHER_PREFIX.length);
  const parts = rest.split(":");
  if (parts.length !== 4) {
    throw new MfaCryptoError("INVALID_MFA_CIPHERTEXT", "Formato de envelope MFA corrompido.");
  }
  const [keyId, ivB64, tagB64, ctB64] = parts;
  if (!KEY_ID_REGEX.test(keyId)) {
    throw new MfaCryptoError("INVALID_MFA_CIPHERTEXT", "Identificador de chave MFA inválido no registro.");
  }
  const { keys } = parseMfaKeyRing(options.env ?? process.env);
  const key = keys.get(keyId);
  if (!key) {
    throw new MfaCryptoError("MFA_KEY_NOT_FOUND", `Chave MFA indisponível para versão configurada (${keyId}).`);
  }

  try {
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const ct = Buffer.from(ctB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16 || ct.length === 0) {
      throw new MfaCryptoError("INVALID_MFA_CIPHERTEXT", "Parâmetros GCM MFA inválidos.");
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(buildAad(userId));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    return { secret: plain, keyId, isLegacyPlaintext: false };
  } catch (err) {
    if (err instanceof MfaCryptoError) throw err;
    throw new MfaCryptoError("MFA_DECRYPT_AUTH_FAILED", "Falha de integridade ou chave incorreta ao decifrar material MFA.");
  }
}

/**
 * Após reescrever material MFA, reconstrói o arquivo (VACUUM) e trunca o WAL: remove cópias antigas do segredo em
 * claro que ficam em espaço não alocado das páginas, inclusive resíduos anteriores à migração (INTEGRATION-03).
 * Falha (ex.: outra conexão com transação aberta) não desfaz a migração já confirmada; o CLI avisa para repetir.
 */
function purgeWalResidue(db: DatabaseSync): boolean {
  try {
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    db.exec("VACUUM;");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    return true;
  } catch {
    return false;
  }
}

export function migratePlaintextMfaSecrets(
  db: DatabaseSync,
  actorId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): { migratedCount: number; alreadyEncryptedCount: number; residuePurged: boolean } {
  const rows = db
    .prepare("SELECT id, mfa_secret_enc FROM users WHERE mfa_secret_enc IS NOT NULL")
    .all() as Array<{ id: string; mfa_secret_enc: string }>;

  let migratedCount = 0;
  let alreadyEncryptedCount = 0;
  const now = new Date().toISOString();

  db.exec("PRAGMA secure_delete = ON;"); // zera células antigas: sem resíduo do segredo/cifra anterior em páginas livres
  db.exec("BEGIN IMMEDIATE;");
  try {
    const update = db.prepare("UPDATE users SET mfa_secret_enc = ?, updated_at = ? WHERE id = ?");
    for (const row of rows) {
      if (isEncryptedMfaSecret(row.mfa_secret_enc)) {
        alreadyEncryptedCount++;
        continue;
      }
      const wrapped = encryptMfaSecret(row.mfa_secret_enc, row.id, env);
      update.run(wrapped, now, row.id);
      migratedCount++;
    }
    if (migratedCount > 0) {
      logAuditEvent(db, {
        actorId,
        actorRole: actorId ? "ADMIN" : "SYSTEM_CRYPTO_MIGRATION",
        action: "MFA_SECRET_ENCRYPTION_MIGRATED",
        resourceType: "users",
        outcome: "SUCCESS",
        after: { migratedCount, alreadyEncryptedCount, algorithm: "aes-256-gcm" },
      });
    }
    db.exec("COMMIT;");
    const residuePurged = migratedCount > 0 ? purgeWalResidue(db) : true;
    return { migratedCount, alreadyEncryptedCount, residuePurged };
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export function rotateEncryptedMfaSecrets(
  db: DatabaseSync,
  targetKeyId?: string,
  actorId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): { rotatedCount: number; activeKeyId: string; residuePurged: boolean } {
  const effectiveEnv = targetKeyId ? { ...env, IGC_MFA_ACTIVE_KEY_ID: targetKeyId } : env;
  const ring = parseMfaKeyRing(effectiveEnv);
  const rows = db
    .prepare("SELECT id, mfa_secret_enc FROM users WHERE mfa_secret_enc IS NOT NULL")
    .all() as Array<{ id: string; mfa_secret_enc: string }>;

  let rotatedCount = 0;
  const now = new Date().toISOString();

  db.exec("PRAGMA secure_delete = ON;"); // zera células antigas: sem resíduo do segredo/cifra anterior em páginas livres
  db.exec("BEGIN IMMEDIATE;");
  try {
    const update = db.prepare("UPDATE users SET mfa_secret_enc = ?, updated_at = ? WHERE id = ?");
    for (const row of rows) {
      const dec = decryptMfaSecret(row.mfa_secret_enc, row.id, { allowLegacyPlaintext: false, env: effectiveEnv });
      const rewrapped = encryptMfaSecret(dec.secret, row.id, effectiveEnv);
      update.run(rewrapped, now, row.id);
      rotatedCount++;
    }
    logAuditEvent(db, {
      actorId,
      actorRole: actorId ? "ADMIN" : "SYSTEM_KEY_ROTATION",
      action: "MFA_ENCRYPTION_KEY_ROTATED",
      resourceType: "users",
      outcome: "SUCCESS",
      after: { rotatedCount, activeKeyId: ring.activeKeyId },
    });
    db.exec("COMMIT;");
    const residuePurged = rotatedCount > 0 ? purgeWalResidue(db) : true;
    return { rotatedCount, activeKeyId: ring.activeKeyId, residuePurged };
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}
