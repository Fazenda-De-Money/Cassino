import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { addPlayerTicketAttachment } from "@/lib/services/support-service";
import { extractUploadPayload } from "@/lib/support/upload-parse";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const payload = await extractUploadPayload(req);
    const created = addPlayerTicketAttachment({
      actor: auth.actor,
      ticketId: id,
      fileName: payload.fileName,
      declaredMime: payload.declaredMime,
      buffer: payload.buffer,
      ipHash: getClientIpHash(req),
    });
    return NextResponse.json({ attachment: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
