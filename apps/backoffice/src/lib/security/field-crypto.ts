import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

const PREFIX = "aeadv1:";
const KEY_ID_RE = /^[a-zA-Z0-9_-]{1,32}$/;

export class FieldCryptoError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface StorageKeyRing {
  activeKeyId: string;
  keys: Map<string, Buffer>;
}

function decodeKey32(raw: string): Buffer {
  const t = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(t)) return Buffer.from(t, "hex");
  const b64u = Buffer.from(t, "base64url");
  if (b64u.length === 32) return b64u;
  const b64 = Buffer.from(t, "base64");
  if (b64.length === 32) return b64;
  throw new FieldCryptoError("STORAGE_KEY_INVALID", "Chave AEAD deve ter exatamente 32 bytes (256 bits).");
}

function assertAad(aad: string): Buffer {
  if (!aad || !aad.trim() || aad.split(":").filter(Boolean).length < 3) {
    throw new FieldCryptoError("STORAGE_AAD_INVALID", "AAD obrigatória no formato table:rowId:column.");
  }
  return Buffer.from(aad, "utf8");
}

/** Faz parse do keyring externo em `IGC_STORAGE_ENCRYPTION_KEYS` com falha fechada. */
export function parseStorageKeyRing(env: Record<string, string | undefined> = process.env): StorageKeyRing {
  const raw = (env.IGC_STORAGE_ENCRYPTION_KEYS ?? "").trim();
  if (!raw) throw new FieldCryptoError("STORAGE_KEY_MISSING", "IGC_STORAGE_ENCRYPTION_KEYS ausente.");
  const keys = new Map<string, Buffer>();
  for (const entry of raw.split(",")) {
    const idx = entry.indexOf(":");
    if (idx <= 0) throw new FieldCryptoError("STORAGE_KEY_INVALID", "Entrada inválida em IGC_STORAGE_ENCRYPTION_KEYS.");
    const kid = entry.slice(0, idx).trim();
    const mat = entry.slice(idx + 1).trim();
    if (!KEY_ID_RE.test(kid)) throw new FieldCryptoError("STORAGE_KEY_INVALID", "Identificador keyId inválido.");
    keys.set(kid, decodeKey32(mat));
  }
  const active = (env.IGC_STORAGE_ENCRYPTION_ACTIVE_KID ?? "").trim() || keys.keys().next().value!;
  if (!keys.has(active)) throw new FieldCryptoError("STORAGE_ACTIVE_KEY_MISSING", "Chave ativa ausente no keyring.");
  return { activeKeyId: active, keys };
}

/** Criptografa campo em AES-256-GCM vinculando AAD `table:rowId:column`. */
export function encryptField(plaintext: string, aad: string, env: Record<string, string | undefined> = process.env): string {
  const { activeKeyId, keys } = parseStorageKeyRing(env);
  const key = keys.get(activeKeyId)!;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(assertAad(aad));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${activeKeyId}:${iv.toString("base64url")}:${tag.toString("base64url")}:${ct.toString("base64url")}`;
}

/** Descriptografa envelope `aeadv1:` falhando fechado para chave/tag/AAD inválidas. */
export function decryptField(
  payload: string,
  aad: string,
  env: Record<string, string | undefined> = process.env,
): { plaintext: string; keyId: string } {
  if (!payload.startsWith(PREFIX)) throw new FieldCryptoError("STORAGE_PAYLOAD_INVALID", "Envelope AEAD inválido.");
  const parts = payload.slice(PREFIX.length).split(":");
  if (parts.length !== 4) throw new FieldCryptoError("STORAGE_PAYLOAD_INVALID", "Estrutura AEAD malformada.");
  const [keyId, ivStr, tagStr, ctStr] = parts;
  const { keys } = parseStorageKeyRing(env);
  const key = keys.get(keyId);
  if (!key) throw new FieldCryptoError("STORAGE_KEY_NOT_FOUND", `Chave ${keyId} ausente no keyring.`);
  const iv = Buffer.from(ivStr, "base64url");
  const tag = Buffer.from(tagStr, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new FieldCryptoError("STORAGE_PAYLOAD_INVALID", "IV ou AuthTag com tamanho inválido.");
  }
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(assertAad(aad));
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(Buffer.from(ctStr, "base64url")), decipher.final()]);
    return { plaintext: pt.toString("utf8"), keyId };
  } catch {
    throw new FieldCryptoError("STORAGE_DECRYPT_FAILED", "Falha de autenticação AEAD ou chave incompatível.");
  }
}

/** Reempacota campo cifrado para `IGC_STORAGE_ENCRYPTION_ACTIVE_KID` durante rotação. */
export function rewrapEncryptedField(
  payload: string,
  aad: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const { plaintext } = decryptField(payload, aad, env);
  return encryptField(plaintext, aad, env);
}

/** Limpa páginas livres e reduz resíduos no WAL após migração de plaintext para AEAD. */
export function purgeSqliteFreePages(db: DatabaseSync): void {
  db.exec("PRAGMA secure_delete = ON; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
}
