import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { revokeAllOtherOwnSessions } from "@/lib/services/pam-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  const revokedCount = revokeAllOtherOwnSessions(auth.actor, getClientIpHash(req));
  return NextResponse.json({ ok: true, revokedCount });
}
