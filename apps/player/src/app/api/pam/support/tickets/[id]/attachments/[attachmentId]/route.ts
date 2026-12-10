import type { NextRequest } from "next/server";
import { proxyBinaryFromPam } from "@/lib/server/player-services-proxy";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const { id, attachmentId } = await context.params;
  return proxyBinaryFromPam(
    req,
    `/api/v1/pam/support/tickets/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`,
  );
}
