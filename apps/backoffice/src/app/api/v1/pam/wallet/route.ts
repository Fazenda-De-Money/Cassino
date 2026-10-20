import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { getPlayerWallet } from "@/lib/services/pam-service";

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json(getPlayerWallet(auth.actor.id));
}
