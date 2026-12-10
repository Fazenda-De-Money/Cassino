export const ROLES = [
  "PLAYER",
  "SUPPORT",
  "FINANCIAL_ANALYST",
  "SECURITY_ANALYST",
  "COMPLIANCE",
  "ADMIN",
  "SUPER_ADMIN",
] as const;

export type Role = (typeof ROLES)[number];

export const USER_STATUSES = [
  "ACTIVE",
  "VOLUNTARY_SUSPENDED",
  "SELF_EXCLUDED",
  "SUSPENDED_ADMIN",
  "CLOSED",
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export const PERMISSIONS = [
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
  // v2 — módulos B/C (preferências, notificações, CMS, analytics, suporte)
  "pam:preferences:write",
  "pam:notifications:read",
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type ApprovalActionType =
  | "USER_STATUS_CHANGE"
  | "USER_ROLE_CHANGE"
  | "ROLE_PERMISSION_UPDATE"
  | "ENV_SETTINGS_UPDATE"
  | "REWARD_CAMPAIGN_ACTIVATE"
  | "REWARD_GRANT"
  | "REWARD_REVOKE";

export interface AuthenticatedActor {
  id: string;
  email: string;
  syntheticHandle: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  requiresBirthYear: boolean;
  mfaEnabled: boolean;
  sessionId: string;
  familyId: string;
  mfaVerified: boolean;
  csrfToken: string;
  permissions: Permission[];
}
