import type { DatabaseSync } from "node:sqlite";
import { ApprovalActionType, Permission, Role } from "@/lib/types";

export const ROLE_HIERARCHY: Record<Role, number> = {
  PLAYER: 10,
  SUPPORT: 20,
  FINANCIAL_ANALYST: 20,
  SECURITY_ANALYST: 30,
  COMPLIANCE: 40,
  ADMIN: 50,
  SUPER_ADMIN: 60,
};

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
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
