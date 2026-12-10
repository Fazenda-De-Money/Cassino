import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getPlayerTicketDetail, transitionPlayerTicketStatus } from "@/lib/services/support-service";

const PlayerTicketTransitionSchema = z.object({
  action: z.enum(["CLOSE", "REOPEN"]),
  note: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:read" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    return NextResponse.json(getPlayerTicketDetail(auth.actor.id, id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, PlayerTicketTransitionSchema);
    return NextResponse.json(
      transitionPlayerTicketStatus({
        actor: auth.actor,
        ticketId: id,
        action: body.action,
        note: body.note,
        ipHash: getClientIpHash(req),
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
