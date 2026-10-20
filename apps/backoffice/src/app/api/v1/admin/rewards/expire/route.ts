import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { expireOverdueGrants } from "@/lib/services/rewards-service";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:write" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(expireOverdueGrants(auth.actor, getClientIpHash(req)));
}
