import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { addPlayerTicketMessage } from "@/lib/services/support-service";

const PostMessageSchema = z.object({
  body: z.string().trim().min(2).max(4000),
});

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const parsed = await parseJsonBody(req, PostMessageSchema);
    return NextResponse.json(
      addPlayerTicketMessage({
        actor: auth.actor,
        ticketId: id,
        body: parsed.body,
        ipHash: getClientIpHash(req),
      }),
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
