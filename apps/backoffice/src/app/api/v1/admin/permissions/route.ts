import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createApprovalRequest, validateRolePermissionChange } from "@/lib/services/maker-checker-service";
import { PERMISSIONS, ROLES } from "@/lib/types";

const UpdatePermSchema = z
  .object({
    role: z.enum(ROLES),
    permission: z.enum(PERMISSIONS),
    grant: z.boolean(),
    justification: z.string().min(10).max(240),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:permissions:read" });
  if (!auth.ok) return auth.response;
  const db = getDb();
  const rows = db.prepare("SELECT role, permission, granted_by, updated_at FROM role_permissions ORDER BY role, permission").all();
  return NextResponse.json(
    { roles: ROLES, allPermissions: PERMISSIONS, assignments: rows },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:permissions:write", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, UpdatePermSchema);
    validateRolePermissionChange(body.role, body.permission, body.grant);
    const approval = createApprovalRequest(
      auth.actor,
      {
        actionType: "ROLE_PERMISSION_UPDATE",
        targetResourceType: "role_permission",
        targetResourceId: body.role,
        payload: { permission: body.permission, grant: body.grant },
        justification: body.justification,
      },
      getClientIpHash(req),
    );
    return NextResponse.json({ approval, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
