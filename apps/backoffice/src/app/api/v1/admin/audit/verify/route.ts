import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { verifyAuditChain } from "@/lib/security/audit";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:audit:read" });
  if (!auth.ok) return auth.response;
  return NextResponse.json(verifyAuditChain(getDb()));
}
