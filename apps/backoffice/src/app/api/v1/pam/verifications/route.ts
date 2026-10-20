import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getSimulatedVerifications, submitSimulatedVerification } from "@/lib/services/pam-service";

const VerifySchema = z
  .object({
    kycSyntheticRef: z.string().min(6).max(40),
    declaredBirthYear: z.number().int().min(1920).max(2025),
    regionCode: z.string().min(2).max(16),
  })
  .strict();

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ verifications: getSimulatedVerifications(auth.actor.id) });
}

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, VerifySchema);
    return NextResponse.json({ verifications: submitSimulatedVerification(auth.actor, body, getClientIpHash(req)) });
  } catch (err) {
    return handleApiError(err);
  }
}
