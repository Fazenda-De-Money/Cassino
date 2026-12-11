import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listRewardsOverview } from "@/lib/services/rewards-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:read" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(listRewardsOverview(), { headers: { "Cache-Control": "no-store" } });
}
