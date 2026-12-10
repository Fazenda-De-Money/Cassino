import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_ROLE_PERMISSIONS, V2_ADDED_ROLE_PERMISSIONS, staticPermissionCeiling } from "../lib/security/rbac";
import { PERMISSIONS, ROLES, type Permission, type Role } from "../lib/types";

/**
 * Bootstrap estrutural obrigatório (F03-OPS-01 / SECURITY-03): RBAC padrão e parâmetros de segurança.
 * Não depende do seed sintético, roda em todo ambiente e é aplicado de forma incremental por versão:
 * upgrades v1 -> v2 inserem apenas o delta v2 via INSERT OR IGNORE, preservando revogações maker-checker.
 */
export const SECURITY_BASELINE_VERSION = 2;

export const BASELINE_ENV_SETTINGS: ReadonlyArray<[key: string, value: string, description: string]> = [
  ["session_idle_minutes", "30", "Timeout ocioso de sessão em minutos"],
  ["session_max_hours", "12", "Duração máxima absoluta de sessão em horas"],
  ["brute_force_max_attempts", "5", "Tentativas falhas antes de bloqueio temporário"],
  ["brute_force_lockout_minutes", "15", "Duração do bloqueio de força bruta em minutos"],
  ["admin_require_mfa", "true", "Exigir MFA ativo para operadores administrativos"],
];

/** Sem estas permissões o SUPER_ADMIN não consegue operar nem corrigir o RBAC via maker-checker. */
const SUPER_ADMIN_CRITICAL: Permission[] = [
  "admin:permissions:read",
  "admin:permissions:write",
  "admin:approvals:read",
  "admin:approvals:decide",
];

const POSITIVE_INT_SETTINGS = ["session_idle_minutes", "session_max_hours", "brute_force_max_attempts", "brute_force_lockout_minutes"];

export function bootstrapSecurityBaseline(db: DatabaseSync): "APPLIED" | "ALREADY_APPLIED" {
  const row = db.prepare("SELECT version FROM bootstrap_state WHERE key = 'security_baseline'").get() as
    | { version: number }
    | undefined;
  if (row && row.version > SECURITY_BASELINE_VERSION) {
    throw new SecurityBaselineError([`BOOTSTRAP_VERSION_UNSUPPORTED:${row.version}`]);
  }
  if (row && row.version === SECURITY_BASELINE_VERSION) return "ALREADY_APPLIED";

  const now = new Date().toISOString();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const insertPerm = db.prepare(
      "INSERT OR IGNORE INTO role_permissions (role, permission, granted_by, updated_at) VALUES (?, ?, 'SYSTEM_BOOTSTRAP', ?)",
    );
    const hasGrants = db.prepare("SELECT 1 FROM role_permissions LIMIT 1").get();
    if (!hasGrants) {
      for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
        for (const perm of perms) insertPerm.run(role, perm, now);
      }
    } else if (!row || row.version < 2) {
      // Banco existente (v1 ou legado sem marcador): aplica somente delta v2 sem restaurar revogações v1.
      for (const [role, perms] of Object.entries(V2_ADDED_ROLE_PERMISSIONS)) {
        for (const perm of perms) insertPerm.run(role, perm, now);
      }
    }
    const insertSetting = db.prepare(
      "INSERT OR IGNORE INTO env_settings (key, value, description, updated_by, updated_at) VALUES (?, ?, ?, 'SYSTEM_BOOTSTRAP', ?)",
    );
    for (const [k, v, d] of BASELINE_ENV_SETTINGS) insertSetting.run(k, v, d, now);
    db.prepare(
      "INSERT INTO bootstrap_state (key, version, applied_at) VALUES ('security_baseline', ?, ?) " +
        "ON CONFLICT(key) DO UPDATE SET version = excluded.version, applied_at = excluded.applied_at",
    ).run(SECURITY_BASELINE_VERSION, now);
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return "APPLIED";
}

/** Retorna os problemas estruturais encontrados (lista vazia = íntegro). Nunca corrige nada. */
export function validateSecurityBaseline(db: DatabaseSync, env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];
  const marker = db.prepare("SELECT version FROM bootstrap_state WHERE key = 'security_baseline'").get() as
    | { version: number }
    | undefined;
  if (!marker || marker.version < SECURITY_BASELINE_VERSION) problems.push("BOOTSTRAP_MARKER_MISSING");
  if (marker && marker.version > SECURITY_BASELINE_VERSION) problems.push(`BOOTSTRAP_VERSION_UNSUPPORTED:${marker.version}`);

  const settings = new Map(
    (db.prepare("SELECT key, value FROM env_settings").all() as Array<{ key: string; value: string }>).map((r) => [r.key, r.value]),
  );
  for (const [key] of BASELINE_ENV_SETTINGS) {
    if (!settings.has(key)) problems.push(`SETTING_MISSING:${key}`);
  }
  const mfa = settings.get("admin_require_mfa");
  if (mfa !== undefined && mfa !== "true" && mfa !== "false") problems.push("SETTING_INVALID:admin_require_mfa");
  if (env.NODE_ENV === "production" && mfa !== "true") problems.push("ADMIN_MFA_NOT_ENFORCED_IN_PRODUCTION");
  for (const key of POSITIVE_INT_SETTINGS) {
    const v = settings.get(key);
    if (v !== undefined && !(Number.isInteger(Number(v)) && Number(v) > 0)) problems.push(`SETTING_INVALID:${key}`);
  }

  const grants = db.prepare("SELECT role, permission FROM role_permissions").all() as Array<{ role: string; permission: string }>;
  const known = new Set<string>(PERMISSIONS);
  const superAdmin = new Set<string>();
  for (const g of grants) {
    if (!(ROLES as readonly string[]).includes(g.role) || !known.has(g.permission)) {
      problems.push(`GRANT_UNKNOWN:${g.role}:${g.permission}`);
      continue;
    }
    if (staticPermissionCeiling(g.role as Role, g.permission as Permission, true)) problems.push(`GRANT_ABOVE_CEILING:${g.role}:${g.permission}`);
    if (g.role === "SUPER_ADMIN") superAdmin.add(g.permission);
  }
  for (const p of SUPER_ADMIN_CRITICAL) if (!superAdmin.has(p)) problems.push(`SUPER_ADMIN_PERMISSION_MISSING:${p}`);
  return problems;
}

export class SecurityBaselineError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`SECURITY_BASELINE_INVALID: ${problems.join(", ")}`);
    this.problems = problems;
  }
}
