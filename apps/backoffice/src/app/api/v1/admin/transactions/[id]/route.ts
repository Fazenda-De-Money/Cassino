import { NextRequest } from "next/server";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";
import { recordImmutableBlockAttempt } from "@/lib/services/admin-service";

async function blockMutation(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { requireAdmin: true });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  recordImmutableBlockAttempt(auth.actor, "ledger_entry", id, req.method, getClientIpHash(req));
  return jsonError(
    403,
    "IMMUTABLE_DOMAIN_RECORD",
    "O back-office não pode modificar ou excluir lançamentos confirmados do ledger.",
  );
}

export const PUT = blockMutation;
export const PATCH = blockMutation;
export const DELETE = blockMutation;
