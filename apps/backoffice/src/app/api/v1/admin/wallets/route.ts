import { NextRequest, NextResponse } from "next/server";
import { listAdminWalletsHybrid } from "@/lib/financial-core/bff-service";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:wallets:read" });
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    await listAdminWalletsHybrid(auth.actor, {
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 20),
      search: sp.get("search") || "",
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
