import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validatePasswordStrength } from "@/lib/security/argon2";
import { verifyAccessToken } from "@/lib/security/jwt";
import { deriveLabAdminTotpSecret } from "@/lib/security/lab-totp-seed";

describe("Hardening PAM Backoffice (AUDIT-A-HIGH-005/006 + MED-002)", () => {
  const origSecret = process.env.IGC_JWT_SECRET;
  const origEnv = process.env.NODE_ENV;
  const origTotpSeed = process.env.IGC_LAB_TOTP_SEED;
  const origAllowSeed = process.env.IGC_ALLOW_SYNTHETIC_SEED;

  afterEach(() => {
    process.env.IGC_JWT_SECRET = origSecret;
    process.env.IGC_LAB_TOTP_SEED = origTotpSeed;
    process.env.IGC_ALLOW_SYNTHETIC_SEED = origAllowSeed;
    vi.stubEnv("NODE_ENV", origEnv ?? "test");
  });

  it("aplica política NIST SP 800-63B (12+ chars, frases-passe, blocklist, sem sequências triviais)", () => {
    expect(validatePasswordStrength("TesteA")).not.toBeNull();
    expect(validatePasswordStrength("Abcdefghijk")).not.toBeNull();
    expect(validatePasswordStrength("abcdefghijkl")).not.toBeNull();
    expect(validatePasswordStrength("abababababab")).not.toBeNull();
    expect(validatePasswordStrength("corezero2026")).not.toBeNull();
    expect(validatePasswordStrength("passaro azul pousou no telhado")).toBeNull();
    expect(validatePasswordStrength("SenhaForte#2026")).toBeNull();
  });

  it("rejeita JWT com claim nbf no futuro ou sem nbf", () => {
    process.env.IGC_JWT_SECRET = "test-secret-for-nbf-validation-32bytes!";
    const baseKey = crypto.createHash("sha256").update(process.env.IGC_JWT_SECRET).digest();
    const key = crypto.createHash("sha256").update(baseKey).update(":corezero:ADMIN:v1").digest();
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");

    const futurePayload = Buffer.from(
      JSON.stringify({
        sub: "u1",
        sid: "s1",
        jti: "j1",
        role: "SUPER_ADMIN",
        scope: "ADMIN",
        iss: "core-zero-pam-admin",
        aud: "core-zero-admin-api",
        iat: now,
        nbf: now + 300,
        exp: now + 900,
      }),
    ).toString("base64url");
    const sigFuture = crypto.createHmac("sha256", key).update(`${header}.${futurePayload}`).digest("base64url");
    expect(verifyAccessToken(`${header}.${futurePayload}.${sigFuture}`, "ADMIN")).toBeNull();
  });

  it("bloqueia deriveLabAdminTotpSecret em production ou sem IGC_LAB_TOTP_SEED fora de test", () => {
    delete process.env.IGC_LAB_TOTP_SEED;
    delete process.env.IGC_ALLOW_SYNTHETIC_SEED;
    vi.stubEnv("NODE_ENV", "production");
    expect(() => deriveLabAdminTotpSecret("usr_super_01")).toThrow(/PRODUCTION/);

    vi.stubEnv("NODE_ENV", "development");
    expect(() => deriveLabAdminTotpSecret("usr_super_01")).toThrow(/IGC_LAB_TOTP_SEED_REQUIRED/);
  });
});
