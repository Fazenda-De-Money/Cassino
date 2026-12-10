import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { addPlayerTicketAttachment, scanTicketAttachment } from "@/lib/services/support-player-service";
import { extractUploadPayload } from "@/lib/support/upload-parse";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const payload = await extractUploadPayload(req);
    const ipHash = getClientIpHash(req);
    const created = addPlayerTicketAttachment({
      actor: auth.actor,
      ticketId: id,
      fileName: payload.fileName,
      declaredMime: payload.declaredMime,
      buffer: payload.buffer,
      ipHash,
    }) as { id: string };
    if (process.env.IGC_AV_SCAN_MODE === "async_queue") {
      return NextResponse.json({ attachment: created, queued: true }, { status: 201 });
    }
    const attachment = await scanTicketAttachment({
      actor: auth.actor,
      ticketId: id,
      attachmentId: created.id,
      ipHash,
    });
    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
