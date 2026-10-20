import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { requestRewardRevocation } from "@/lib/services/rewards-service";

const RevokeSchema = z.object({ reason: z.string().min(10).max(240) }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:revoke" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, RevokeSchema);
    const approval = requestRewardRevocation(auth.actor, id, body.reason, getClientIpHash(req));
    return NextResponse.json({ approval, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
