import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { listUsersAdmin } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:users:read" });
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    listUsersAdmin({
      search: sp.get("search") || undefined,
      role: sp.get("role") || undefined,
      status: sp.get("status") || undefined,
      sortBy: sp.get("sortBy") || undefined,
      sortDir: sp.get("sortDir") || undefined,
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 20),
    }),
  );
}
