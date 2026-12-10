import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { getClientIpHash } from "@/lib/security/guard";
import {
  adminUpdateTicket,
  getAdminTicketDetail,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from "@/lib/services/support-service";
import { SUPPORT_ACTION_PERMISSION, authorizeSupportAdmin } from "@/lib/support/support-authz";
import { hasPermission } from "@/lib/security/rbac";
import { getDb } from "@/db";

const AdminUpdateTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedTo: z.string().min(1).max(80).nullable().optional(),
  note: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.readTicket);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    return NextResponse.json(
      getAdminTicketDetail(id, {
        // Notas internas só para quem pode escrevê-las; a rota do Player nunca as inclui.
        includeInternalNotes: hasPermission(getDb(), auth.actor.role, SUPPORT_ACTION_PERMISSION.readInternalNotes),
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  let body: z.infer<typeof AdminUpdateTicketSchema>;
  try {
    body = await parseJsonBody(req.clone() as NextRequest, AdminUpdateTicketSchema);
  } catch (err) {
    return handleApiError(err);
  }
  // Permissão pelo que muda (INTEGRATION-03): encerrar/resolver exige admin:support:close; atribuir, priorizar ou
  // outro status exige admin:support:assign. Ambos se a requisição fizer as duas coisas. Sem mudança = assign.
  const closing = body.status === "CLOSED" || body.status === "RESOLVED";
  const assigning = !closing || body.assignedTo !== undefined || body.priority !== undefined;
  const auth = authorizeSupportAdmin(req, assigning ? SUPPORT_ACTION_PERMISSION.assignOrStatus : SUPPORT_ACTION_PERMISSION.closeOrResolve);
  if (!auth.ok) return auth.response;
  if (assigning && closing) {
    const closeAuth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.closeOrResolve);
    if (!closeAuth.ok) return closeAuth.response;
  }
  try {
    const { id } = await context.params;
    return NextResponse.json(
      adminUpdateTicket({
        actor: auth.actor,
        ticketId: id,
        status: body.status,
        priority: body.priority,
        assignedTo: body.assignedTo,
        note: body.note,
        ipHash: getClientIpHash(req),
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
