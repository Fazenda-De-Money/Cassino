import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { exportPlayerDataSubjectBundle } from "@/lib/services/pam/privacy-lifecycle-service";

export async function GET(req: NextRequest) {
  const targetUserId = req.nextUrl.searchParams.get("userId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;

  const bundle = exportPlayerDataSubjectBundle(auth.actor, getClientIpHash(req));
  return NextResponse.json({ export: bundle }, { headers: { "Cache-Control": "no-store" } });
}
