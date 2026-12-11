import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { drainAttachmentScanQueue, getAttachmentQueueStats } from "@/lib/support/av-queue-worker";

const DrainSchema = z.object({ limit: z.number().int().min(1).max(25).optional() }).strict();

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "admin:support:read", requireAdmin: true });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ queue: getAttachmentQueueStats() });
}

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "admin:support:reply", requireAdmin: true });
  if (!auth.ok) return auth.response;
  try {
    const rawText = await req.text().catch(() => "");
    const parsedLimit = rawText.trim()
      ? DrainSchema.parse(JSON.parse(rawText)).limit
      : undefined;
    const result = await drainAttachmentScanQueue({
      actor: auth.actor,
      ipHash: getClientIpHash(req),
      limit: parsedLimit,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
