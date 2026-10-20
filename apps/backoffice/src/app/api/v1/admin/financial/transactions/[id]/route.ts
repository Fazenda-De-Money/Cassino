import { NextRequest, NextResponse } from "next/server";
import {
  UUID_PARAM_RE,
  adminLookupTransaction,
  financialRouteErrorResponse,
} from "@/lib/financial-core/bff-service";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:transactions:read" });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UUID_PARAM_RE.test(id)) {
    return jsonError(400, "INVALID_TRANSACTION_ID", "transaction_id deve ser um UUID válido.");
  }

  try {
    const data = await adminLookupTransaction(auth.actor, id, getClientIpHash(req));
    return NextResponse.json(data);
  } catch (err) {
    return financialRouteErrorResponse(err);
  }
}
