import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { logAuditEvent } from "@/lib/security/audit";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";
import { ROLE_HIERARCHY, hasPermission } from "@/lib/security/rbac";
import { getUserDetailAdmin } from "@/lib/services/admin-service";
import { createApprovalRequest } from "@/lib/services/maker-checker-service";
import { ROLES, USER_STATUSES, type Role, type UserStatus } from "@/lib/types";

const AdminUserActionSchema = z
  .object({
    actionType: z.enum(["USER_STATUS_CHANGE", "USER_ROLE_CHANGE"]),
    status: z.enum(USER_STATUSES).optional(),
    role: z.enum(ROLES).optional(),
    justification: z.string().min(10).max(300),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.actionType === "USER_STATUS_CHANGE" && !val.status) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["status"], message: "Campo status é obrigatório." });
    }
    if (val.actionType === "USER_ROLE_CHANGE" && !val.role) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["role"], message: "Campo role é obrigatório." });
    }
  });

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:users:read" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const revealEmail = req.nextUrl.searchParams.get("revealEmail") === "true";

  if (revealEmail) {
    const db = getDb();
    if (!hasPermission(db, auth.actor.role, "admin:users:read_pii")) {
      return jsonError(403, "FORBIDDEN_PERMISSION", "Permissão necessária ausente: admin:users:read_pii.");
    }
    if (!auth.actor.mfaVerified) {
      return jsonError(403, "MFA_STEP_UP_REQUIRED", "Verificação MFA obrigatória para revelar e-mail completo.");
    }
  }

  try {
    const detail = getUserDetailAdmin(id, { revealEmail });
    if (revealEmail) {
      logAuditEvent(getDb(), {
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        sessionId: auth.actor.sessionId,
        action: "ADMIN_USER_PII_REVEALED",
        resourceType: "user",
        resourceId: id,
        outcome: "SUCCESS",
        ipHash: getClientIpHash(req),
      });
    }
    return NextResponse.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:users:write", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, AdminUserActionSchema);
    const db = getDb();

    if (body.actionType === "USER_ROLE_CHANGE" && !hasPermission(db, auth.actor.role, "admin:users:role")) {
      return jsonError(403, "FORBIDDEN_PERMISSION", "Permissão necessária ausente: admin:users:role.");
    }

    const target = db.prepare("SELECT role, status FROM users WHERE id = ?").get(id) as
      | { role: Role; status: UserStatus }
      | undefined;
    if (!target) {
      return jsonError(404, "USER_NOT_FOUND", "Usuário alvo não encontrado.");
    }
    if (target.status === "CLOSED") {
      return jsonError(409, "ACCOUNT_CLOSED_IMMUTABLE", "Contas encerradas são imutáveis.");
    }
    if (ROLE_HIERARCHY[auth.actor.role] < ROLE_HIERARCHY[target.role]) {
      return jsonError(403, "ROLE_HIERARCHY_VIOLATION", "Hierarquia insuficiente para alterar este usuário.");
    }
    if (body.actionType === "USER_ROLE_CHANGE" && body.role === "SUPER_ADMIN" && auth.actor.role !== "SUPER_ADMIN") {
      return jsonError(403, "SUPER_ADMIN_REQUIRED", "Apenas SUPER_ADMIN pode solicitar promoção a SUPER_ADMIN.");
    }

    const payload = body.actionType === "USER_STATUS_CHANGE" ? { status: body.status } : { role: body.role };
    const approval = createApprovalRequest(
      auth.actor,
      {
        actionType: body.actionType,
        targetResourceType: "user",
        targetResourceId: id,
        payload,
        justification: body.justification,
      },
      getClientIpHash(req),
    );
    return NextResponse.json({ approval, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
