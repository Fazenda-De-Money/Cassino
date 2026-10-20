import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getPlayerLimits, updatePlayerLimits } from "@/lib/services/pam-service";

const LimitsSchema = z
  .object({
    dailyCreditLimit: z.number().int().min(10).max(100000),
    weeklyCreditLimit: z.number().int().min(10).max(500000),
    monthlyCreditLimit: z.number().int().min(10).max(2000000),
    sessionMinutesLimit: z.number().int().min(15).max(480),
    realityCheckMinutes: z.number().int().min(5).max(120),
  })
  .strict();

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ limits: getPlayerLimits(auth.actor.id) });
}

export async function PATCH(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:write", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, LimitsSchema);
    return NextResponse.json({ limits: updatePlayerLimits(auth.actor, body, getClientIpHash(req)) });
  } catch (err) {
    return handleApiError(err);
  }
}
