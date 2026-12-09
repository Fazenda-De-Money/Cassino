import crypto from "node:crypto";

const COMMON_WEAK_PASSWORDS = new Set([
  "password123!",
  "password1234",
  "admin12345!",
  "admin123456!",
  "qwerty1234!",
  "qwerty123456",
  "1234567890!",
  "123456789012",
  "igaming123!",
  "letmein123!",
  "letmein12345",
  "welcome123!",
  "welcome12345",
  "corezero123!",
  "labzero#2026",
]);

function getArgonParams() {
  return {
    memory: Number(process.env.IGC_ARGON2_MEMORY || 19456),
    passes: Number(process.env.IGC_ARGON2_PASSES || 2),
    parallelism: 1,
    tagLength: 32,
  };
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 12 || password.length > 128) {
    return "A senha deve ter entre 12 e 128 caracteres.";
  }
  if (!/[a-z]/.test(password)) {
    return "A senha deve conter ao menos uma letra minúscula.";
  }
  if (!/[A-Z]/.test(password)) {
    return "A senha deve conter ao menos uma letra maiúscula.";
  }
  if (!/[0-9]/.test(password)) {
    return "A senha deve conter ao menos um número.";
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "A senha deve conter ao menos um símbolo especial.";
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return "Senha encontrada em lista de credenciais fracas conhecidas.";
  }
  return null;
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
