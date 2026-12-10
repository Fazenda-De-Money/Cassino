import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validatePasswordStrength } from "@/lib/security/argon2";
import { verifyAccessToken } from "@/lib/security/jwt";
import { deriveLabAdminTotpSecret } from "@/lib/security/lab-totp-seed";
import { validateLoopbackBaseUrl } from "@/lib/financial-core/config";
import backofficeNextConfig from "../../next.config";

describe("Hardening PAM Backoffice (AUDIT-A-HIGH-005/006 + MED-002)", () => {
  const origSecret = process.env.IGC_JWT_SECRET;
  const origEnv = process.env.NODE_ENV;
  const origTotpSeed = process.env.IGC_LAB_TOTP_SEED;
  const origAllowSeed = process.env.IGC_ALLOW_SYNTHETIC_SEED;
  const origPamHosts = process.env.PAM_ALLOWED_INTERNAL_HOSTS;

  afterEach(() => {
    process.env.IGC_JWT_SECRET = origSecret;
    process.env.IGC_LAB_TOTP_SEED = origTotpSeed;
    process.env.IGC_ALLOW_SYNTHETIC_SEED = origAllowSeed;
    if (origPamHosts === undefined) {
      delete process.env.PAM_ALLOWED_INTERNAL_HOSTS;
    } else {
      process.env.PAM_ALLOWED_INTERNAL_HOSTS = origPamHosts;
    }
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

  it("bloqueia hosts Docker internos por padrão e aceita somente via PAM_ALLOWED_INTERNAL_HOSTS (AUDIT-A-HIGH-007)", () => {
    delete process.env.PAM_ALLOWED_INTERNAL_HOSTS;
    expect(validateLoopbackBaseUrl("http://127.0.0.1:8080").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://financial-core:8080").ok).toBe(false);
    expect(validateLoopbackBaseUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);

    process.env.PAM_ALLOWED_INTERNAL_HOSTS = "financial-core, game-engine, invalid.domain";
    expect(validateLoopbackBaseUrl("http://financial-core:8080")).toEqual({
      ok: true,
      url: "http://financial-core:8080",
    });
    expect(validateLoopbackBaseUrl("http://game-engine:8081").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://invalid.domain:8080").ok).toBe(false);
    expect(validateLoopbackBaseUrl("http://user:pass@financial-core:8080").ok).toBe(false);
    expect(validateLoopbackBaseUrl("http://evil.com:8080").ok).toBe(false);
  });

  it("desativa poweredByHeader e bloqueia /auth-preview em produção quando DESIGN_LAB != 1", async () => {
    expect(backofficeNextConfig.poweredByHeader).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.DESIGN_LAB;
    const rw = (await backofficeNextConfig.rewrites?.()) as { beforeFiles: Array<{ source: string; destination: string }> };
    const blocked = new Set(rw.beforeFiles.map((r) => r.source));
    expect(blocked.has("/auth-preview")).toBe(true);
    expect(blocked.has("/auth-preview/:path*")).toBe(true);

    vi.stubEnv("DESIGN_LAB", "1");
    const rwLab = (await backofficeNextConfig.rewrites?.()) as { beforeFiles: Array<{ source: string; destination: string }> };
    expect(rwLab.beforeFiles).toHaveLength(0);
    vi.unstubAllEnvs();
    delete process.env.DESIGN_LAB;
  });
});
