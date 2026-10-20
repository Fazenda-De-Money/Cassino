import { NextRequest } from "next/server";
import { getDb } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req);
  if (!auth.ok) return auth.response;

  const db = getDb();
  logAuditEvent(db, {
    actorId: auth.actor.id,
    actorRole: auth.actor.role,
    sessionId: auth.actor.sessionId,
    action: "REWARD_CONVERSION_BLOCKED",
    resourceType: "reward_wallet",
    resourceId: auth.actor.id,
    outcome: "DENIED",
    ipHash: getClientIpHash(req),
  });

  return jsonError(
    403,
    "REWARDS_NON_CONVERTIBLE",
    "Pontos de recompensa experimentais não podem ser convertidos em dinheiro ou créditos do ledger.",
  );
}
