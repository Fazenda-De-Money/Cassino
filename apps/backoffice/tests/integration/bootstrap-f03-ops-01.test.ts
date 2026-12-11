import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { bootstrapSecurityBaseline, validateSecurityBaseline } from "@/db/bootstrap";
import { provisionFirstSuperAdmin } from "@/db/provision-admin";
import { DEFAULT_ROLE_PERMISSIONS, hasPermission } from "@/lib/security/rbac";
import { validateRolePermissionChange } from "@/lib/services/maker-checker-service";
import { loginScoped } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const env = process.env as Record<string, string | undefined>;
const EXPECTED_GRANTS = Object.values(DEFAULT_ROLE_PERMISSIONS).reduce((n, p) => n + p.length, 0);
const STRONG = "Op-Provisao#2026-forte!";

function count(sql: string): number {
  return (getDb().prepare(sql).get() as { n: number }).n;
}

describe("F03-OPS-01 — bootstrap estrutural independente do seed sintético", () => {
  let dbFile = "";
  const saved = { NODE_ENV: env.NODE_ENV, SEED: env.IGC_ALLOW_SYNTHETIC_SEED, MFA_KEY: env.IGC_MFA_ENCRYPTION_KEY };

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-boot-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
  });

  afterEach(() => {
    if (saved.NODE_ENV === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = saved.NODE_ENV;
    if (saved.SEED === undefined) delete env.IGC_ALLOW_SYNTHETIC_SEED;
    else env.IGC_ALLOW_SYNTHETIC_SEED = saved.SEED;
    if (saved.MFA_KEY === undefined) delete env.IGC_MFA_ENCRYPTION_KEY;
    else env.IGC_MFA_ENCRYPTION_KEY = saved.MFA_KEY;
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
  });

  function openProductionWithoutSeed() {
    env.NODE_ENV = "production";
    delete env.IGC_ALLOW_SYNTHETIC_SEED;
    return getDb();
  }

  it("banco vazio em produção sem seed: RBAC e settings completos, zero usuários sintéticos", () => {
    const db = openProductionWithoutSeed();
    expect(count("SELECT COUNT(*) n FROM role_permissions")).toBe(EXPECTED_GRANTS);
    expect(count("SELECT COUNT(*) n FROM users")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM env_settings WHERE key='admin_require_mfa' AND value='true'")).toBe(1);
    expect(count("SELECT COUNT(*) n FROM env_settings WHERE key='lab_banner_enabled'")).toBe(0);
    expect(hasPermission(db, "SUPER_ADMIN", "admin:permissions:write")).toBe(true);
    expect(hasPermission(db, "PLAYER", "admin:dashboard:read")).toBe(false);
    expect(validateSecurityBaseline(db)).toEqual([]);
  });

  it("bootstrap repetido é idempotente e não sobrescreve revogação aprovada (maker-checker)", () => {
    const db = openProductionWithoutSeed();
    db.prepare("DELETE FROM role_permissions WHERE role='SUPPORT' AND permission='admin:users:write'").run();
    expect(bootstrapSecurityBaseline(db)).toBe("ALREADY_APPLIED");
    resetDbForTests(dbFile);
    const reopened = getDb();
    expect(hasPermission(reopened, "SUPPORT", "admin:users:write")).toBe(false);
    expect(count("SELECT COUNT(*) n FROM role_permissions")).toBe(EXPECTED_GRANTS - 1);
  });

  it("banco existente (seed legado, sem marcador) adota grants atuais sem reinserir revogados", () => {
    env.NODE_ENV = "test";
    const db = getDb();
    db.prepare("DELETE FROM bootstrap_state").run();
    db.prepare("DELETE FROM role_permissions WHERE role='SUPPORT' AND permission='admin:users:write'").run();
    expect(bootstrapSecurityBaseline(db)).toBe("APPLIED");
    expect(hasPermission(db, "SUPPORT", "admin:users:write")).toBe(false);
    expect(count("SELECT COUNT(*) n FROM users")).toBeGreaterThan(0);
    expect(validateSecurityBaseline(db)).toEqual([]);
  });

  it("falha parcial no bootstrap faz rollback completo (nada aplicado, sem marcador)", () => {
    const db = openProductionWithoutSeed();
    db.exec("DELETE FROM role_permissions; DELETE FROM env_settings; DELETE FROM bootstrap_state;");
    db.exec("CREATE TRIGGER boom BEFORE INSERT ON env_settings BEGIN SELECT RAISE(ABORT, 'falha simulada'); END;");
    expect(() => bootstrapSecurityBaseline(db)).toThrow(/falha simulada/);
    expect(count("SELECT COUNT(*) n FROM role_permissions")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM bootstrap_state")).toBe(0);
  });

  it("estrutura incompleta (permissão crítica ausente) falha fechado na inicialização", () => {
    const db = openProductionWithoutSeed();
    db.prepare("DELETE FROM role_permissions WHERE role='SUPER_ADMIN' AND permission='admin:approvals:decide'").run();
    resetDbForTests(dbFile);
    expect(() => getDb()).toThrow(/SUPER_ADMIN_PERMISSION_MISSING:admin:approvals:decide/);
  });

  it("permissões inconsistentes (acima do teto ou desconhecidas) falham fechado", () => {
    const db = openProductionWithoutSeed();
    db.prepare("INSERT INTO role_permissions (role, permission, updated_at) VALUES ('SUPPORT','admin:permissions:write','x')").run();
    db.prepare("INSERT INTO role_permissions (role, permission, updated_at) VALUES ('ADMIN','admin:root:everything','x')").run();
    const problems = validateSecurityBaseline(db);
    expect(problems).toContain("GRANT_ABOVE_CEILING:SUPPORT:admin:permissions:write");
    expect(problems).toContain("GRANT_UNKNOWN:ADMIN:admin:root:everything");
    resetDbForTests(dbFile);
    expect(() => getDb()).toThrow(/SECURITY_BASELINE_INVALID/);
  });

  it("produção recusa admin_require_mfa diferente de 'true'", () => {
    const db = openProductionWithoutSeed();
    db.prepare("UPDATE env_settings SET value='false' WHERE key='admin_require_mfa'").run();
    resetDbForTests(dbFile);
    expect(() => getDb()).toThrow(/ADMIN_MFA_NOT_ENFORCED_IN_PRODUCTION/);
  });

  it("teto estático é a mesma fonte para maker-checker e bootstrap", () => {
    expect(() => validateRolePermissionChange("SUPPORT", "admin:users:read_pii", true)).toThrow();
    expect(() => validateRolePermissionChange("SUPER_ADMIN", "admin:permissions:write", false)).toThrow();
    expect(() => validateRolePermissionChange("COMPLIANCE", "admin:users:read_pii", true)).not.toThrow();
    // INTEGRATION-03: SUPPORT tem o mesmo nível numérico de FINANCIAL_ANALYST, mas não pode receber analytics.
    expect(() => validateRolePermissionChange("SUPPORT", "admin:analytics:read", true)).toThrow();
    expect(() => validateRolePermissionChange("FINANCIAL_ANALYST", "admin:analytics:read", true)).not.toThrow();
  });

  it("provisionamento autorizado: SUPER_ADMIN único, MFA obrigatório, sem senha padrão, auditado", async () => {
    const db = openProductionWithoutSeed();
    env.IGC_MFA_ENCRYPTION_KEY = Buffer.alloc(32, 0x42).toString("hex");
    expect(() => provisionFirstSuperAdmin(db, { email: "op@lab.invalid", displayName: "Operador", password: "fraca" })).toThrow();
    const { userId, otpauthUri } = provisionFirstSuperAdmin(db, {
      email: "operador.inicial@lab.invalid",
      displayName: "Operador Inicial",
      password: STRONG,
    });
    const row = db.prepare("SELECT role, mfa_enabled, mfa_secret_enc FROM users WHERE id=?").get(userId) as {
      role: string;
      mfa_enabled: number;
      mfa_secret_enc: string | null;
    };
    expect(row.role).toBe("SUPER_ADMIN");
    expect(row.mfa_enabled).toBe(1);
    expect(row.mfa_secret_enc).toBeTruthy();
    expect(count("SELECT COUNT(*) n FROM audit_logs WHERE action='ADMIN_FIRST_SUPER_ADMIN_PROVISIONED'")).toBe(1);
    expect(() =>
      provisionFirstSuperAdmin(db, { email: "segundo@lab.invalid", displayName: "Segundo", password: STRONG }),
    ).toThrow(/maker-checker/);

    env.NODE_ENV = "test"; // banco já em cache: o seed não roda novamente
    const totpSecret = new URL(otpauthUri).searchParams.get("secret")!;
    const jar = await loginScoped("operador.inicial@lab.invalid", { password: STRONG, totpSecret, scope: "ADMIN" });
    expect(jar.userId).toBe(userId);
  });

  it("bootstrap v2: mínimo privilégio em instalação limpa e upgrade incremental v1 -> v2 preservando revogações", () => {
    const db = openProductionWithoutSeed();
    expect(EXPECTED_GRANTS).toBe(142);
    expect(hasPermission(db, "ADMIN", "admin:content:write")).toBe(true);
    expect(hasPermission(db, "ADMIN", "admin:analytics:export")).toBe(false);
    expect(hasPermission(db, "SUPPORT", "admin:support:reply")).toBe(true);
    expect(hasPermission(db, "SUPPORT", "admin:support:close")).toBe(false);
    expect(hasPermission(db, "PLAYER", "pam:preferences:write")).toBe(true);

    // Simula banco v1 com revogação prévia em SUPPORT e sem grants v2
    db.prepare("DELETE FROM role_permissions WHERE permission LIKE 'admin:content:%' OR permission LIKE 'admin:analytics:%' OR permission LIKE 'admin:support:%' OR permission IN ('pam:preferences:write','pam:notifications:read')").run();
    db.prepare("DELETE FROM role_permissions WHERE role='SUPPORT' AND permission='admin:users:write'").run();
    db.prepare("UPDATE bootstrap_state SET version = 1 WHERE key = 'security_baseline'").run();

    expect(bootstrapSecurityBaseline(db)).toBe("APPLIED");
    expect(hasPermission(db, "SUPPORT", "admin:users:write")).toBe(false);
    expect(hasPermission(db, "SUPPORT", "admin:support:read")).toBe(true);
    expect(hasPermission(db, "SUPER_ADMIN", "admin:analytics:export")).toBe(true);
    expect(validateSecurityBaseline(db)).toEqual([]);

    // Versão futura desconhecida e PLAYER com permissão admin falham fechado
    expect(validateSecurityBaseline(db)).toEqual([]);
    db.prepare("INSERT INTO role_permissions (role, permission, updated_at) VALUES ('PLAYER','admin:content:read','x')").run();
    expect(validateSecurityBaseline(db)).toContain("GRANT_ABOVE_CEILING:PLAYER:admin:content:read");
    db.prepare("DELETE FROM role_permissions WHERE role='PLAYER' AND permission='admin:content:read'").run();
    db.prepare("UPDATE bootstrap_state SET version = 99 WHERE key = 'security_baseline'").run();
    expect(() => bootstrapSecurityBaseline(db)).toThrow(/BOOTSTRAP_VERSION_UNSUPPORTED:99/);
  });
});
