import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listAuditLogsAdmin } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:audit:read" });
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    listAuditLogsAdmin(
      Number(sp.get("page") || 1),
      Number(sp.get("pageSize") || 30),
      sp.get("outcome") || "",
      sp.get("action") || "",
    ),
  );
}
