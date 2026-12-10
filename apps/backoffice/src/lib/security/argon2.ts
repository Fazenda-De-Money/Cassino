import crypto from "node:crypto";
import { findBlockedPasswordReason } from "./password-blocklist";

function getArgonParams() {
  return {
    memory: Number(process.env.IGC_ARGON2_MEMORY || 19456),
    passes: Number(process.env.IGC_ARGON2_PASSES || 2),
    parallelism: 1,
    tagLength: 32,
  };
}

// Política alinhada à NIST SP 800-63-4 / OWASP ASVS: comprimento (12..128), frases-passe/Unicode
// e blocklist offline abrangente com normalização contra variações previsíveis.
export function validatePasswordStrength(password: string, contextTerms: string[] = []): string | null {
  if (password.length < 12 || password.length > 128) {
    return "A senha deve ter entre 12 e 128 caracteres.";
  }
  const normalized = password.trim().toLowerCase().replace(/\s+/g, "");
  if (normalized.length < 12 && new Set([...password]).size < 4) {
    return "A senha não pode ser composta apenas por espaços repetidos.";
  }
  if (new Set([...password]).size < 4) {
    return "A senha deve conter ao menos 4 caracteres distintos.";
  }
  return findBlockedPasswordReason(password, contextTerms);
}

export function hashPassword(plain: string): string {
  const { memory, passes, parallelism, tagLength } = getArgonParams();
  const nonce = crypto.randomBytes(16);
  const tag = crypto.argon2Sync("argon2id", {
    message: plain,
    nonce,
    parallelism,
    tagLength,
    memory,
    passes,
  });
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${nonce.toString("base64url")}$${tag.toString("base64url")}`;
}

export function verifyPassword(plain: string, phcHash: string): boolean {
  try {
    const parts = phcHash.split("$");
    if (parts.length !== 6 || parts[1] !== "argon2id" || parts[2] !== "v=19") {
      return false;
    }
    const paramMap = Object.fromEntries(
      parts[3].split(",").map((kv) => {
        const [k, v] = kv.split("=");
        return [k, Number(v)];
      }),
    );
    const memory = paramMap.m;
    const passes = paramMap.t;
    const parallelism = paramMap.p;
    if (!Number.isFinite(memory) || !Number.isFinite(passes) || !Number.isFinite(parallelism)) {
      return false;
    }
    const nonce = Buffer.from(parts[4], "base64url");
    const expectedTag = Buffer.from(parts[5], "base64url");
    if (nonce.length < 8 || expectedTag.length < 16) {
      return false;
    }
    const computedTag = crypto.argon2Sync("argon2id", {
      message: plain,
      nonce,
      parallelism,
      tagLength: expectedTag.length,
      memory,
      passes,
    });
    return crypto.timingSafeEqual(computedTag, expectedTag);
  } catch {
    return false;
  }
}

// Dummy hash pré-calculado por processo para equalizar tempo em e-mail inexistente.
let dummyHashCache: string | null = null;
export function verifyAgainstDummy(plain: string): void {
  if (!dummyHashCache) {
    dummyHashCache = hashPassword("Dummy#EqualizeTiming2026!");
  }
  verifyPassword(plain, dummyHashCache);
}
