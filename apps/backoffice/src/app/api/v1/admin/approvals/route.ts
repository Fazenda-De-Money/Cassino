import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:approvals:read" });
  if (!auth.ok) return auth.response;
  const db = getDb();
  const status = (req.nextUrl.searchParams.get("status") || "").trim();
  const items = db
    .prepare(
      `SELECT a.*, m.synthetic_handle as maker_handle, m.email as maker_email,
              c.synthetic_handle as checker_handle
       FROM approval_requests a
       JOIN users m ON m.id = a.maker_id
       LEFT JOIN users c ON c.id = a.checker_id
       WHERE (? = '' OR a.status = ?)
       ORDER BY a.created_at DESC LIMIT 50`,
    )
    .all(status, status);
  return NextResponse.json({ items });
}
