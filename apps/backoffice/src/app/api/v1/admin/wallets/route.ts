import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listWalletsAdmin } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:wallets:read" });
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    listWalletsAdmin(Number(sp.get("page") || 1), Number(sp.get("pageSize") || 20), sp.get("search") || ""),
  );
}
