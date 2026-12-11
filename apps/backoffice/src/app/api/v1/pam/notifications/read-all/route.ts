import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { markAllPlayerNotificationsRead } from "@/lib/services/player-notifications-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(markAllPlayerNotificationsRead(auth.actor, getClientIpHash(req)));
  } catch (err) {
    return handleApiError(err);
  }
}
