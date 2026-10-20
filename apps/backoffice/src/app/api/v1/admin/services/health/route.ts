import { NextRequest, NextResponse } from "next/server";
import { probeLocalServicesHealth } from "@/lib/financial-core/bff-service";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:dashboard:read" });
  if (!auth.ok) return auth.response;

  const services = await probeLocalServicesHealth();
  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    services,
  });
}
