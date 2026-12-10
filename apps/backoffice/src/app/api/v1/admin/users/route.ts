import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";
import { hasPermission } from "@/lib/security/rbac";
import { listUsersAdmin } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:users:read" });
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const revealEmail = sp.get("revealEmail") === "true";

  if (revealEmail) {
    const db = getDb();
    if (!hasPermission(db, auth.actor.role, "admin:users:read_pii")) {
      return jsonError(403, "FORBIDDEN_PERMISSION", "Permissão necessária ausente: admin:users:read_pii.");
    }
    if (!auth.actor.mfaVerified) {
      return jsonError(403, "MFA_STEP_UP_REQUIRED", "Verificação MFA obrigatória para revelar e-mails completos.");
    }
    logAuditEvent(db, {
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      sessionId: auth.actor.sessionId,
      action: "ADMIN_USER_PII_REVEALED",
      resourceType: "user_list",
      resourceId: "list",
      outcome: "SUCCESS",
      ipHash: getClientIpHash(req),
      after: {
        page: Number(sp.get("page") || 1),
        pageSize: Number(sp.get("pageSize") || 20),
        hasSearch: Boolean(sp.get("search")?.trim()),
      },
    });
  }

  return NextResponse.json(
    listUsersAdmin({
      search: sp.get("search") || undefined,
      role: sp.get("role") || undefined,
      status: sp.get("status") || undefined,
      sortBy: sp.get("sortBy") || undefined,
      sortDir: sp.get("sortDir") || undefined,
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 20),
      revealEmail,
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
