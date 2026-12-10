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
import { authorizeSupportAdmin, canAccessSupportPermission } from "@/lib/support/support-authz";

const AdminUpdateTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedTo: z.string().min(1).max(80).nullable().optional(),
  note: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeSupportAdmin(req, "admin:support:read", "read");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    return NextResponse.json(
      getAdminTicketDetail(id, {
        includeInternalNotes: canAccessSupportPermission(auth.actor.role, "admin:support:notes:read"),
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeSupportAdmin(req, "admin:support:assign", "write");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, AdminUpdateTicketSchema);
    if (body.status === "CLOSED" || body.status === "RESOLVED") {
      const closeAuth = authorizeSupportAdmin(req, "admin:support:close", "write");
      if (!closeAuth.ok) return closeAuth.response;
    }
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
