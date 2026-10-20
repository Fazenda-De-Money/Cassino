import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { getPlayerActivity } from "@/lib/services/pam-service";

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ activity: getPlayerActivity(auth.actor.id) });
}
