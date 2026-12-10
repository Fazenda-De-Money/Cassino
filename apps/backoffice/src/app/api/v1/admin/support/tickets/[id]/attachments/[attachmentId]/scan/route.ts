import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { getClientIpHash } from "@/lib/security/guard";
import { scanTicketAttachment } from "@/lib/services/support-player-service";
import { SUPPORT_ACTION_PERMISSION, authorizeSupportAdmin } from "@/lib/support/support-authz";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const auth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.readAttachment);
  if (!auth.ok) return auth.response;
  try {
    const { id, attachmentId } = await context.params;
    const attachment = await scanTicketAttachment({
      actor: auth.actor,
      ticketId: id,
      attachmentId,
      ipHash: getClientIpHash(req),
    });
    return NextResponse.json({ attachment }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
