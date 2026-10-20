import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listReconciliationReports } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:reconciliation:read" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(listReconciliationReports());
}
