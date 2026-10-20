import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { requestRewardGrant } from "@/lib/services/rewards-service";

const GrantSchema = z
  .object({
    userId: z.string().min(4),
    campaignId: z.string().min(4),
    grantPeriodKey: z.string().min(4).max(32),
    idempotencyKey: z.string().min(8).max(80),
    justification: z.string().min(10).max(240),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:grant" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, GrantSchema);
    const result = requestRewardGrant(auth.actor, body, getClientIpHash(req));
    return NextResponse.json({ ...result, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
