import { NextRequest, NextResponse } from "next/server";
import { getPlayerFinancialView } from "@/lib/financial-core/bff-service";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const targetUserId = sp.get("userId") || sp.get("owner_id") || sp.get("ownerId") || undefined;
  const auth = authorizeRequest(req, { permission: "pam:self:read", resourceOwnerId: targetUserId });
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getPlayerFinancialView(auth.actor));
}
