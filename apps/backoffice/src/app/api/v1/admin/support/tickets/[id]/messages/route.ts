import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { getClientIpHash } from "@/lib/security/guard";
import { adminPostTicketMessage, TICKET_STATUSES } from "@/lib/services/support-service";
import { SUPPORT_ACTION_PERMISSION, authorizeSupportAdmin } from "@/lib/support/support-authz";

const AdminMessageSchema = z.object({
  body: z.string().trim().min(2).max(4000),
  isInternal: z.boolean().default(false),
  nextStatus: z.enum(TICKET_STATUSES).optional(),
});

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const baseAuth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.replyPublic);
  if (!baseAuth.ok) return baseAuth.response;
  try {
    const preBody = await parseJsonBody(req, AdminMessageSchema);
    if (preBody.isInternal) {
      const notesAuth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.writeInternalNote);
      if (!notesAuth.ok) return notesAuth.response;
    }
    const { id } = await context.params;
    return NextResponse.json(
      adminPostTicketMessage({
        actor: baseAuth.actor,
        ticketId: id,
        body: preBody.body,
        isInternal: preBody.isInternal,
        nextStatus: preBody.nextStatus,
        ipHash: getClientIpHash(req),
      }),
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
