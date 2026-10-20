import { NextRequest, NextResponse } from "next/server";
import {
  UUID_PARAM_RE,
  adminLookupWalletEntries,
  financialRouteErrorResponse,
} from "@/lib/financial-core/bff-service";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ walletId: string }> },
) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:transactions:read" });
  if (!auth.ok) return auth.response;

  const { walletId } = await context.params;
  if (!UUID_PARAM_RE.test(walletId)) {
    return jsonError(400, "INVALID_WALLET_ID", "wallet_id deve ser um UUID válido.");
  }

  const sp = req.nextUrl.searchParams;
  const rawCursor = Number(sp.get("cursor") || 0);
  const rawLimit = Number(sp.get("limit") || 20);
  const cursor = Number.isFinite(rawCursor) && rawCursor > 0 ? Math.trunc(rawCursor) : undefined;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.trunc(rawLimit)) : 20;

  try {
    const data = await adminLookupWalletEntries(auth.actor, walletId, { cursor, limit }, getClientIpHash(req));
    return NextResponse.json(data);
  } catch (err) {
    return financialRouteErrorResponse(err);
  }
}
