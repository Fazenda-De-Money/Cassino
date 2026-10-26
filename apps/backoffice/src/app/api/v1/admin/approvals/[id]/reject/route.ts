import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { rejectRequest } from "@/lib/services/maker-checker-service";

const RejectSchema = z.object({ note: z.string().min(5).max(240) }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:approvals:decide", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, RejectSchema);
    const approval = rejectRequest(auth.actor, id, body.note, getClientIpHash(req));
    return NextResponse.json({ approval });
  } catch (err) {
    return handleApiError(err);
  }
}
