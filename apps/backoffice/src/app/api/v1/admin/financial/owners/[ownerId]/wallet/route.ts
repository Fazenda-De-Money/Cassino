import { NextRequest, NextResponse } from "next/server";
import {
  OWNER_ID_PARAM_RE,
  adminLookupWalletByOwner,
  financialRouteErrorResponse,
} from "@/lib/financial-core/bff-service";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ ownerId: string }> },
) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:wallets:read" });
  if (!auth.ok) return auth.response;

  const { ownerId } = await context.params;
  if (!OWNER_ID_PARAM_RE.test(ownerId)) {
    return jsonError(400, "INVALID_OWNER_ID", "Identificador owner_id inválido.");
  }

  try {
    const data = await adminLookupWalletByOwner(auth.actor, ownerId, getClientIpHash(req));
    return NextResponse.json(data);
  } catch (err) {
    return financialRouteErrorResponse(err);
  }
}
