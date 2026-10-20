import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/security/csrf";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { logoutSession } from "@/lib/services/auth-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req);
  if (!auth.ok) return auth.response;

  logoutSession(auth.actor.sessionId, auth.actor.id, auth.actor.role, getClientIpHash(req));
  const res = NextResponse.json({ ok: true });
  clearAuthCookies(res, req);
  return res;
}
