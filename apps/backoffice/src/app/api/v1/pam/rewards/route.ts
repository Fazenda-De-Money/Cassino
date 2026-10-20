import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { getPlayerRewards } from "@/lib/services/rewards-service";

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json(getPlayerRewards(auth.actor.id));
}
