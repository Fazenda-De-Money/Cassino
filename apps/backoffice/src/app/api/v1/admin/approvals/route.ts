import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeRequest } from "@/lib/security/guard";
import { maskEmailServer } from "@/lib/services/admin-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:approvals:read" });
  if (!auth.ok) return auth.response;
  const db = getDb();
  const status = (req.nextUrl.searchParams.get("status") || "").trim();
  const rawItems = db
    .prepare(
      `SELECT a.*, m.synthetic_handle as maker_handle, m.email as maker_email,
              c.synthetic_handle as checker_handle
       FROM approval_requests a
       JOIN users m ON m.id = a.maker_id
       LEFT JOIN users c ON c.id = a.checker_id
       WHERE (? = '' OR a.status = ?)
       ORDER BY a.created_at DESC LIMIT 50`,
    )
    .all(status, status) as Array<Record<string, unknown> & { maker_email?: string }>;
  const items = rawItems.map((row) => ({
    ...row,
    maker_email: maskEmailServer(String(row.maker_email ?? "")),
    email_masked: true,
  }));
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
