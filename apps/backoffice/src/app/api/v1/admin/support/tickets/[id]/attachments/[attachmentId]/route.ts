import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { getClientIpHash } from "@/lib/security/guard";
import { readAttachmentForActor } from "@/lib/services/support-service";
import { SUPPORT_ACTION_PERMISSION, authorizeSupportAdmin } from "@/lib/support/support-authz";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const auth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.readAttachment);
  if (!auth.ok) return auth.response;
  try {
    const { id, attachmentId } = await context.params;
    const file = readAttachmentForActor({
      actor: auth.actor,
      ticketId: id,
      attachmentId,
      allowAdmin: true,
      ipHash: getClientIpHash(req),
    });
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${file.originalName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "X-Scan-Status": file.scanStatus,
        "X-Quarantine-Status": file.quarantineStatus,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
