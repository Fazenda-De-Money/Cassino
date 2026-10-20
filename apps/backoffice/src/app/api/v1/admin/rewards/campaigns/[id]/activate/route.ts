import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { requestCampaignActivation } from "@/lib/services/rewards-service";

const ActivateSchema = z.object({ justification: z.string().min(10).max(240) }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  try {
    const body = await parseJsonBody(req, ActivateSchema);
    const approval = requestCampaignActivation(auth.actor, id, body.justification, getClientIpHash(req));
    return NextResponse.json({ approval, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
