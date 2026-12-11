import type { NextRequest } from "next/server";
import { handleAttachmentUploadBff } from "@/lib/server/player-services-proxy";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleAttachmentUploadBff(req, id);
}
