import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getPlayerProfile, updatePlayerProfile } from "@/lib/services/pam-service";

const UpdateProfileSchema = z
  .object({
    displayName: z.string().min(2).max(80).optional(),
    locale: z.enum(["pt-BR", "en-US"]).optional(),
    timezone: z.string().min(3).max(60).optional(),
    regionCode: z.string().min(2).max(16).optional(),
    declaredBirthYear: z.number().int().min(1920).max(2100).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ profile: getPlayerProfile(auth.actor.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:write", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, UpdateProfileSchema);
    const profile = updatePlayerProfile(auth.actor, body, getClientIpHash(req));
    return NextResponse.json({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}
