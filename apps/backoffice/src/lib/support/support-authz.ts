import type { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";
import { logAuditEvent } from "@/lib/security/audit";
import type { AuthenticatedActor, Permission, Role } from "@/lib/types";

export const SUPPORT_GRANULAR_PERMISSIONS = [
  "admin:support:read",
  "admin:support:reply",
  "admin:support:assign",
  "admin:support:close",
  "admin:support:notes:read",
  "admin:support:notes:write",
  "admin:support:attachments:read",
] as const;

export type SupportGranularPermission = (typeof SUPPORT_GRANULAR_PERMISSIONS)[number];

export const SUPPORT_PERMISSION_MANIFEST = {
  contractTarget: "SECURITY-03",
  fallbackPolicy: "FAIL_CLOSED_STRICT",
  playerPermissions: ["pam:self:read", "pam:self:write"] as const,
  adminRolesAllowed: ["SUPPORT", "COMPLIANCE", "ADMIN", "SUPER_ADMIN"] as readonly Role[],
  requiredGranularPermissions: SUPPORT_GRANULAR_PERMISSIONS,
  roleMappingRecommendation: {
    SUPPORT: [
      "admin:support:read",
      "admin:support:reply",
      "admin:support:assign",
      "admin:support:close",
      "admin:support:notes:read",
      "admin:support:notes:write",
      "admin:support:attachments:read",
    ],
    COMPLIANCE: [
      "admin:support:read",
      "admin:support:reply",
      "admin:support:assign",
      "admin:support:close",
      "admin:support:notes:read",
      "admin:support:notes:write",
      "admin:support:attachments:read",
    ],
    ADMIN: SUPPORT_GRANULAR_PERMISSIONS,
    SUPER_ADMIN: SUPPORT_GRANULAR_PERMISSIONS,
  },
} as const;

/**
 * Guard fail-closed para o módulo /api/v1/admin/support/*.
 * Enquanto SECURITY-03 não injeta `admin:support:*` no bootstrap/types centrais,
 * exige admin autenticado com MFA + papéis permitidos + admin:users:read/write;
 * assim que `role_permissions` contiver grants `admin:support:*`, enforça a permissão granular exata.
 */
export function authorizeSupportAdmin(
  req: NextRequest,
  requiredGranular: SupportGranularPermission,
  mode: "read" | "write",
): { ok: true; actor: AuthenticatedActor } | { ok: false; response: NextResponse } {
  const basePerm: Permission = mode === "write" ? "admin:users:write" : "admin:users:read";
  const auth = authorizeRequest(req, {
    requireAdmin: true,
    permission: basePerm,
    allowRoles: ["SUPPORT", "COMPLIANCE", "ADMIN", "SUPER_ADMIN"],
  });
  if (!auth.ok) return auth;

  const db = getDb();
  if (!canAccessSupportPermission(auth.actor.role, requiredGranular)) {
    logAuditEvent(db, {
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      sessionId: auth.actor.sessionId,
      action: "SUPPORT_PERMISSION_DENIED",
      resourceType: "permission",
      resourceId: requiredGranular,
      outcome: "DENIED",
      ipHash: getClientIpHash(req),
    });
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN_PERMISSION", `Permissão necessária ausente: ${requiredGranular}.`),
    };
  }

  return auth;
}

export function canAccessSupportPermission(role: Role, required: SupportGranularPermission): boolean {
  const db = getDb();
  const hasGranularSeeded = db
    .prepare("SELECT 1 as ok FROM role_permissions WHERE permission LIKE 'admin:support:%' LIMIT 1")
    .get();
  if (!hasGranularSeeded) return true;
  return Boolean(
    db.prepare("SELECT 1 as ok FROM role_permissions WHERE role = ? AND permission = ?").get(role, required),
  );
}
