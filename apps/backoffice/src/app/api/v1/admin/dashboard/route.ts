import { NextRequest, NextResponse } from "next/server";
import { getDashboardHybrid } from "@/lib/financial-core/bff-service";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:dashboard:read" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getDashboardHybrid());
}
