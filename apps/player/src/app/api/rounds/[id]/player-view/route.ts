import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { jsonPlayerError } from "@/lib/server/pam-proxy";
import { fetchSanitizedPlayerRoundView } from "@/lib/server/sim-report-client";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuthenticatedPlayer(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return jsonPlayerError(400, "INVALID_ROUND_ID", "Identificador de rodada inválido.");
  }

  const result = await fetchSanitizedPlayerRoundView(id);
  if (!result.ok) {
    return jsonPlayerError(result.status, result.code, result.message);
  }
  if (result.round.player_id !== auth.actor.id) {
    return jsonPlayerError(403, "BOLA_DENIED", "Acesso negado à rodada de outro participante.");
  }

  return NextResponse.json(
    {
      dataOrigin: "LIVE_SERVICE",
      round: result.round,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
