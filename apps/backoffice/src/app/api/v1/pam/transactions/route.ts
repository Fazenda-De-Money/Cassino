import { NextRequest, NextResponse } from "next/server";
import { getPlayerFinancialEntries } from "@/lib/financial-core/bff-service";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const targetUserId = sp.get("userId") || sp.get("owner_id") || sp.get("ownerId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;

  const rawCursor = Number(sp.get("cursor") || 0);
  const rawLimit = Number(sp.get("limit") || 20);
  const cursor = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.trunc(rawCursor) : undefined;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.trunc(rawLimit)) : 20;

  return NextResponse.json(await getPlayerFinancialEntries(auth.actor, { cursor, limit }));
}
