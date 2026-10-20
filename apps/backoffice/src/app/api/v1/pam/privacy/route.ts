import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getPrivacySettings, updatePrivacySettings } from "@/lib/services/pam-service";

const PrivacySchema = z
  .object({
    marketingOptIn: z.boolean().optional(),
    analyticsOptIn: z.boolean().optional(),
    personalizedOffersOptIn: z.boolean().optional(),
    sessionAnomalyAlerts: z.boolean().optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ privacy: getPrivacySettings(auth.actor.id) });
}

export async function PATCH(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:write", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, PrivacySchema);
    return NextResponse.json({ privacy: updatePrivacySettings(auth.actor, body, getClientIpHash(req)) });
  } catch (err) {
    return handleApiError(err);
  }
}
