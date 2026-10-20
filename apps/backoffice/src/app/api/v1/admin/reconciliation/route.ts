import { NextRequest, NextResponse } from "next/server";
import { getAdminReconciliationHybrid } from "@/lib/financial-core/bff-service";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:reconciliation:read" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getAdminReconciliationHybrid(auth.actor, getClientIpHash(req)));
}
