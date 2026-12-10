import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listSessionsAdmin } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:sessions:read" });
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    listSessionsAdmin(
      Number(sp.get("page") || 1),
      Number(sp.get("pageSize") || 25),
      sp.get("onlyActive") === "true",
    ),
    { headers: { "Cache-Control": "no-store" } },
  );
}
