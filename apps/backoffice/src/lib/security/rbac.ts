import type { DatabaseSync } from "node:sqlite";
import type { ApprovalActionType, Permission, Role } from "@/lib/types";

export const ROLE_HIERARCHY: Record<Role, number> = {
  PLAYER: 10,
  SUPPORT: 20,
  FINANCIAL_ANALYST: 20,
  SECURITY_ANALYST: 30,
  COMPLIANCE: 40,
  ADMIN: 50,
  SUPER_ADMIN: 60,
};

const V1_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  PLAYER: ["pam:self:read", "pam:self:write"],
  SUPPORT: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:users:write",
    "admin:wallets:read",
    "admin:rounds:read",
    "admin:sessions:read",
    "admin:sessions:revoke",
    "admin:approvals:read",
    "admin:rewards:read",
  ],
  FINANCIAL_ANALYST: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:wallets:read",
    "admin:transactions:read",
    "admin:rounds:read",
    "admin:reconciliation:read",
    "admin:rewards:read",
  ],
  SECURITY_ANALYST: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:users:write",
    "admin:sessions:read",
    "admin:sessions:revoke",
    "admin:alerts:read",
    "admin:alerts:triage",
    "admin:audit:read",
    "admin:approvals:read",
    "admin:approvals:decide",
    "admin:settings:read",
  ],
  COMPLIANCE: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:users:read_pii",
    "admin:users:write",
    "admin:verifications:review",
    "admin:wallets:read",
    "admin:transactions:read",
    "admin:rounds:read",
    "admin:sessions:read",
    "admin:alerts:read",
    "admin:alerts:triage",
    "admin:reconciliation:read",
    "admin:audit:read",
    "admin:permissions:read",
    "admin:approvals:read",
    "admin:approvals:decide",
    "admin:settings:read",
    "admin:rewards:read",
    "admin:rewards:write",
    "admin:rewards:grant",
    "admin:rewards:revoke",
  ],
  ADMIN: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:users:read_pii",
    "admin:users:write",
    "admin:users:role",
    "admin:verifications:review",
    "admin:wallets:read",
    "admin:transactions:read",
    "admin:rounds:read",
    "admin:sessions:read",
    "admin:sessions:revoke",
    "admin:alerts:read",
    "admin:alerts:triage",
    "admin:reconciliation:read",
    "admin:audit:read",
    "admin:permissions:read",
    "admin:approvals:read",
    "admin:approvals:decide",
    "admin:settings:read",
    "admin:settings:write",
    "admin:rewards:read",
    "admin:rewards:write",
    "admin:rewards:grant",
    "admin:rewards:revoke",
  ],
  SUPER_ADMIN: [
    "pam:self:read",
    "pam:self:write",
    "admin:dashboard:read",
    "admin:users:read",
    "admin:users:read_pii",
    "admin:users:write",
    "admin:users:role",
    "admin:verifications:review",
    "admin:wallets:read",
    "admin:transactions:read",
    "admin:rounds:read",
    "admin:sessions:read",
    "admin:sessions:revoke",
    "admin:alerts:read",
    "admin:alerts:triage",
    "admin:reconciliation:read",
    "admin:audit:read",
    "admin:permissions:read",
    "admin:permissions:write",
    "admin:approvals:read",
    "admin:approvals:decide",
    "admin:settings:read",
    "admin:settings:write",
    "admin:rewards:read",
    "admin:rewards:write",
    "admin:rewards:grant",
    "admin:rewards:revoke",
  ],
};

export const V2_ADDED_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  PLAYER: ["pam:preferences:write", "pam:notifications:read"],
  SUPPORT: ["admin:support:read", "admin:support:reply"],
  FINANCIAL_ANALYST: ["admin:analytics:read"],
  SECURITY_ANALYST: ["admin:analytics:read", "admin:support:read"],
  COMPLIANCE: ["admin:content:read", "admin:content:publish", "admin:analytics:read", "admin:support:read", "admin:support:close"],
  ADMIN: [
    "admin:content:read",
    "admin:content:write",
    "admin:content:publish",
    "admin:content:archive",
    "admin:analytics:read",
    "admin:support:read",
    "admin:support:assign",
    "admin:support:reply",
    "admin:support:close",
  ],
  SUPER_ADMIN: [
    "admin:content:read",
    "admin:content:write",
    "admin:content:publish",
    "admin:content:archive",
    "admin:analytics:read",
    "admin:analytics:export",
    "admin:support:read",
    "admin:support:assign",
    "admin:support:reply",
    "admin:support:close",
  ],
};

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  PLAYER: [...V1_ROLE_PERMISSIONS.PLAYER, ...V2_ADDED_ROLE_PERMISSIONS.PLAYER],
  SUPPORT: [...V1_ROLE_PERMISSIONS.SUPPORT, ...V2_ADDED_ROLE_PERMISSIONS.SUPPORT],
  FINANCIAL_ANALYST: [...V1_ROLE_PERMISSIONS.FINANCIAL_ANALYST, ...V2_ADDED_ROLE_PERMISSIONS.FINANCIAL_ANALYST],
  SECURITY_ANALYST: [...V1_ROLE_PERMISSIONS.SECURITY_ANALYST, ...V2_ADDED_ROLE_PERMISSIONS.SECURITY_ANALYST],
  COMPLIANCE: [...V1_ROLE_PERMISSIONS.COMPLIANCE, ...V2_ADDED_ROLE_PERMISSIONS.COMPLIANCE],
  ADMIN: [...V1_ROLE_PERMISSIONS.ADMIN, ...V2_ADDED_ROLE_PERMISSIONS.ADMIN],
  SUPER_ADMIN: [...V1_ROLE_PERMISSIONS.SUPER_ADMIN, ...V2_ADDED_ROLE_PERMISSIONS.SUPER_ADMIN],
};

export function getRolePermissions(db: DatabaseSync, role: Role): Permission[] {
  const rows = db
    .prepare("SELECT permission FROM role_permissions WHERE role = ?")
    .all(role) as Array<{ permission: string }>;
  return rows.map((r) => r.permission as Permission);
}

export function hasPermission(db: DatabaseSync, role: Role, permission: Permission): boolean {
  const row = db
    .prepare("SELECT 1 as ok FROM role_permissions WHERE role = ? AND permission = ?")
    .get(role, permission);
  return Boolean(row);
}

export function isAdminRole(role: Role): boolean {
  return role !== "PLAYER";
}

const CHECKER_ROLES_BY_ACTION: Record<ApprovalActionType, Role[]> = {
  USER_STATUS_CHANGE: ["COMPLIANCE", "ADMIN", "SUPER_ADMIN"],
  USER_ROLE_CHANGE: ["ADMIN", "SUPER_ADMIN"],
  ROLE_PERMISSION_UPDATE: ["ADMIN", "SUPER_ADMIN"],
  ENV_SETTINGS_UPDATE: ["ADMIN", "SUPER_ADMIN"],
  REWARD_CAMPAIGN_ACTIVATE: ["COMPLIANCE", "ADMIN", "SUPER_ADMIN"],
  REWARD_GRANT: ["COMPLIANCE", "ADMIN", "SUPER_ADMIN"],
  REWARD_REVOKE: ["COMPLIANCE", "ADMIN", "SUPER_ADMIN"],
};

export function canActAsChecker(
  makerId: string,
  checkerId: string,
  checkerRole: Role,
  actionType: ApprovalActionType,
): { allowed: boolean; code?: string; reason?: string } {
  if (makerId === checkerId) {
    return {
      allowed: false,
      code: "SOD_VIOLATION",
      reason: "Segregação de funções: o solicitante (Maker) não pode aprovar a própria solicitação.",
    };
  }
  const eligibleRoles = CHECKER_ROLES_BY_ACTION[actionType] ?? [];
  if (!eligibleRoles.includes(checkerRole)) {
    return {
      allowed: false,
      code: "INSUFFICIENT_CHECKER_ROLE",
      reason: `O papel ${checkerRole} não é elegível para aprovar ações do tipo ${actionType}.`,
    };
  }
  return { allowed: true };
}

/**
 * Teto estático de segregação (fonte única para maker-checker e validação do bootstrap).
 * Retorna a violação ou null; não acessa banco.
 */
export function staticPermissionCeiling(
  role: Role,
  permission: Permission,
  grant: boolean,
): { code: string; message: string } | null {
  if (grant) {
    if (role === "PLAYER" && permission.startsWith("admin:")) {
      return {
        code: "PLAYER_ADMIN_PERMISSION_FORBIDDEN",
        message: "Segregação estática: o papel PLAYER não pode receber permissões administrativas.",
      };
    }
    if (permission === "admin:permissions:write" && role !== "SUPER_ADMIN") {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: "Segregação estática: apenas SUPER_ADMIN pode deter admin:permissions:write.",
      };
    }
    if ((permission === "admin:users:role" || permission === "admin:settings:write") && ROLE_HIERARCHY[role] < ROLE_HIERARCHY.ADMIN) {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: `Segregação estática: permissão ${permission} restrita a papéis de nível ADMIN ou superior.`,
      };
    }
    if (
      (permission === "admin:users:read_pii" ||
        permission === "admin:content:read" ||
        permission === "admin:content:publish" ||
        permission === "admin:analytics:export" ||
        permission === "admin:support:close") &&
      ROLE_HIERARCHY[role] < ROLE_HIERARCHY.COMPLIANCE
    ) {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: `Segregação estática: ${permission} restrita a COMPLIANCE, ADMIN ou SUPER_ADMIN.`,
      };
    }
    if (
      (permission === "admin:content:write" || permission === "admin:content:archive" || permission === "admin:support:assign") &&
      ROLE_HIERARCHY[role] < ROLE_HIERARCHY.ADMIN
    ) {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: `Segregação estática: ${permission} restrita a papéis ADMIN ou SUPER_ADMIN.`,
      };
    }
    // SUPPORT tem o mesmo nível numérico de FINANCIAL_ANALYST; o teto é por função, não só por nível (INTEGRATION-03).
    if (permission === "admin:analytics:read" && (role === "SUPPORT" || ROLE_HIERARCHY[role] < ROLE_HIERARCHY.FINANCIAL_ANALYST)) {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: "Segregação estática: admin:analytics:read restrita a analistas ou superiores.",
      };
    }
    if ((permission === "admin:support:read" || permission === "admin:support:reply") && ROLE_HIERARCHY[role] < ROLE_HIERARCHY.SUPPORT) {
      return {
        code: "PRIVILEGED_PERMISSION_FORBIDDEN",
        message: `Segregação estática: ${permission} restrita a operadores de suporte ou superiores.`,
      };
    }
  }
  if (role === "SUPER_ADMIN" && !grant && permission === "admin:permissions:write") {
    return {
      code: "SUPER_ADMIN_LOCKOUT_PREVENTED",
      message: "Não é permitido remover admin:permissions:write do papel SUPER_ADMIN.",
    };
  }
  return null;
}
