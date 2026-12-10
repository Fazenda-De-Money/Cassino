import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/security/argon2";
import { logAuditEvent, redactSensitive, verifyAuditChain } from "@/lib/security/audit";
import { signAccessToken, verifyAccessToken } from "@/lib/security/jwt";
import { validateEthicalRewardRule, validateSyntheticKycRef } from "@/lib/security/sanitize";
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from "@/lib/security/totp";
import { registerPlayer, ServiceError } from "@/lib/services/auth-service";
import { getPlayerProfile, updatePlayerProfile } from "@/lib/services/pam-service";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("Primitivas de Segurança (Argon2id, JWT, TOTP, Audit, Sanitização)", () => {
  it("gera e verifica hash Argon2id PHC e rejeita senhas fracas", () => {
    expect(validatePasswordStrength("abc")).not.toBeNull();
    expect(validatePasswordStrength("Abcde")).not.toBeNull();
    expect(validatePasswordStrength("abcdef")).not.toBeNull();
    expect(validatePasswordStrength("ABCDEF")).not.toBeNull();
    expect(validatePasswordStrength("Password123!")).not.toBeNull();
    expect(validatePasswordStrength("Abcdef")).not.toBeNull();
    expect(validatePasswordStrength("aaaaaaaaaaaa")).not.toBeNull();
    expect(validatePasswordStrength("123456789012")).not.toBeNull();
    expect(validatePasswordStrength("esmeralda2026")).not.toBeNull();
    expect(validatePasswordStrength("password123456")).not.toBeNull();
    expect(validatePasswordStrength("P@ssw0rd2026!")).not.toBeNull();
    expect(validatePasswordStrength("iloveyou1234!")).not.toBeNull();
    expect(validatePasswordStrength("abcabcabcabc")).not.toBeNull();
    expect(validatePasswordStrength("operador2026!", ["operador@lab.test", "Operador Teste"])).not.toBeNull();
    expect(validatePasswordStrength("café serra azul 2026!")).toBeNull();
    expect(validatePasswordStrength("coruja verde navega tranquilo")).toBeNull();
    expect(validatePasswordStrength("Abcdefghijk#1")).toBeNull();
    expect(validatePasswordStrength("LabZero#2026!")).toBeNull();

    const hash = hashPassword("LabZero#2026!");
    expect(hash.startsWith("$argon2id$v=19$")).toBe(true);
    expect(verifyPassword("LabZero#2026!", hash)).toBe(true);
    expect(verifyPassword("WrongPass#2026!", hash)).toBe(false);
  });

  it("assina JWT HS256, rejeita alg:none e rejeita payload adulterado", () => {
    const token = signAccessToken({ sub: "u1", sid: "s1", jti: "j1", role: "PLAYER" }, 60);
    const decoded = verifyAccessToken(token);
    expect(decoded?.sub).toBe("u1");

    const [, payload, sig] = token.split(".");
    const noneAlg = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    expect(verifyAccessToken(`${noneAlg}.${payload}.${sig}`)).toBeNull();

    const tamperedPayload = Buffer.from(
      JSON.stringify({ sub: "u1", sid: "s1", jti: "j1", role: "SUPER_ADMIN", iss: "igaming-core-pam", aud: "igaming-core-api", iat: 1, exp: 9999999999 }),
    ).toString("base64url");
    expect(verifyAccessToken(`${token.split(".")[0]}.${tamperedPayload}.${sig}`)).toBeNull();
  });

  it("valida TOTP RFC 6238 e bloqueia replay no mesmo step", () => {
    const secret = generateTotpSecret();
    const now = 1_760_000_000_000;
    const code = generateTotpCode(secret, now);
    const first = verifyTotpCode(secret, code, null, now);
    expect(first.valid).toBe(true);
    expect(first.matchedStep).not.toBeNull();

    const replay = verifyTotpCode(secret, code, first.matchedStep, now);
    expect(replay.valid).toBe(false);
  });

  it("mantém cadeia SHA-256 íntegra em audit_logs, redige segredos e bloqueia UPDATE/DELETE por trigger", () => {
    const dbFile = path.join("/tmp", `igc-unit-audit-${Date.now()}.db`);
    resetDbForTests(dbFile);
    const db = getDb();

    const redacted = redactSensitive({ password: "secret", nested: { token: "abc", ok: 1 } }) as Record<string, unknown>;
    expect(redacted.password).toBe("[REDACTED]");
    expect((redacted.nested as Record<string, unknown>).token).toBe("[REDACTED]");

    logAuditEvent(db, {
      actorId: "usr_admin_01",
      actorRole: "ADMIN",
      action: "UNIT_TEST_EVENT",
      resourceType: "system",
      outcome: "SUCCESS",
    });

    const check = verifyAuditChain(db);
    expect(check.valid).toBe(true);
    expect(check.checkedCount).toBeGreaterThanOrEqual(2);

    expect(() => db.prepare("UPDATE audit_logs SET action = 'TAMPERED' WHERE seq = 1").run()).toThrow(
      /IMMUTABLE_AUDIT_LOG/,
    );
    expect(() => db.prepare("DELETE FROM audit_logs WHERE seq = 1").run()).toThrow(/IMMUTABLE_AUDIT_LOG/);

    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("bloqueia documentos reais (CPF/SSN) e regras éticas proibidas", () => {
    expect(validateSyntheticKycRef("123.456.789-00").ok).toBe(false);
    expect(validateSyntheticKycRef("SYN-ID-LAB99").ok).toBe(true);
    expect(validateEthicalRewardRule("Campanha de recuperação de perdas semanais").ok).toBe(false);
    expect(validateEthicalRewardRule("Bônus para usuário vulnerável").ok).toBe(false);
    expect(validateEthicalRewardRule("Insígnia educativa de verificação sintética").ok).toBe(true);
  });

  it("gera syntheticHandle único automaticamente quando cadastro envia apenas nome e e-mail", () => {
    const dbFile = path.join("/tmp", `igc-unit-autohandle-${Date.now()}.db`);
    resetDbForTests(dbFile);
    getDb();

    const meta = { ipHash: "ip1", uaHash: "ua1", uaLabel: "vitest" };
    const first = registerPlayer(
      {
        email: "joao.silva1@exemplo.test",
        displayName: "João Silva",
        password: "TesteForte#2026",
        declaredBirthYear: 1998,
        regionCode: "BR-LAB",
      },
      meta,
    );
    const second = registerPlayer(
      {
        email: "joao.silva2@exemplo.test",
        displayName: "João Silva",
        password: "TesteForte#2026",
        declaredBirthYear: 1999,
        regionCode: "BR-LAB",
      },
      meta,
    );

    expect(first.user.syntheticHandle).toBe("joao_silva");
    expect(second.user.syntheticHandle).not.toBe(first.user.syntheticHandle);
    expect(second.user.syntheticHandle.startsWith("joao_silva_")).toBe(true);

    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("permite cadastrar sem ano/região e confirma ano de nascimento apenas no primeiro acesso", () => {
    const dbFile = path.join("/tmp", `igc-unit-first-login-year-${Date.now()}.db`);
    resetDbForTests(dbFile);
    const db = getDb();

    const meta = { ipHash: "ip1", uaHash: "ua1", uaLabel: "vitest" };
    const issued = registerPlayer(
      {
        email: "primeiro.acesso@exemplo.test",
        displayName: "Maria Costa",
        password: "TesteForte#2026",
      },
      meta,
    );

    const profileBefore = getPlayerProfile(issued.user.id) as {
      region_code: string;
      declared_birth_year: number | null;
    };
    expect(profileBefore.region_code).toBe("BR-LAB");
    expect(profileBefore.declared_birth_year).toBeNull();

    const verBefore = db
      .prepare("SELECT age_status FROM user_verifications WHERE user_id = ?")
      .get(issued.user.id) as { age_status: string };
    expect(verBefore.age_status).toBe("PENDING");

    const actor = {
      id: issued.user.id,
      email: issued.user.email,
      syntheticHandle: issued.user.syntheticHandle,
      displayName: issued.user.displayName,
      role: issued.user.role,
      status: issued.user.status,
      requiresBirthYear: true,
      mfaEnabled: false,
      sessionId: issued.sessionId,
      familyId: issued.familyId,
      mfaVerified: false,
      csrfToken: issued.csrfToken,
      permissions: ["pam:self:read", "pam:self:write"] as const,
    };

    expect(() =>
      updatePlayerProfile(
        { ...actor, permissions: [...actor.permissions] },
        { declaredBirthYear: new Date().getUTCFullYear() - 12 },
        "ip1",
      ),
    ).toThrow(ServiceError);

    const updated = updatePlayerProfile(
      { ...actor, permissions: [...actor.permissions] },
      { declaredBirthYear: 1995 },
      "ip1",
    ) as { declared_birth_year: number | null };
    expect(updated.declared_birth_year).toBe(1995);

    const verAfter = db
      .prepare("SELECT age_status FROM user_verifications WHERE user_id = ?")
      .get(issued.user.id) as { age_status: string };
    expect(verAfter.age_status).toBe("VERIFIED_18_PLUS");

    expect(() =>
      updatePlayerProfile(
        { ...actor, permissions: [...actor.permissions] },
        { declaredBirthYear: 1990 },
        "ip1",
      ),
    ).toThrow(/já confirmado/i);

    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });
});
