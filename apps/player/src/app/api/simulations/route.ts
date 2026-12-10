import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { listSimulations } from "@/lib/server/sim-report-client";

export async function GET(req: NextRequest) {
  const access = await requirePlayerGameAccess(req, { mutating: false });
  if (!access.ok) return access.response;

  const payload = await listSimulations();
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
