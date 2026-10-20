import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createCampaign } from "@/lib/services/rewards-service";

const CampaignSchema = z
  .object({
    code: z.string().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(3).max(100),
    description: z.string().min(5).max(240),
    ruleId: z.string().min(4),
    catalogId: z.string().min(4),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, CampaignSchema);
    const campaign = createCampaign(auth.actor, body, getClientIpHash(req));
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
