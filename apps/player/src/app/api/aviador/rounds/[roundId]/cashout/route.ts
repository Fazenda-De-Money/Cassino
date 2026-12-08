import type { NextRequest } from "next/server";
import { AVIADOR_ROUND_ID_PATTERN, cashOutAviadorFlight } from "@/lib/server/aviador-engine";
import { aviadorErrorResponse, aviadorJson, requireAviadorPlayer } from "@/lib/server/aviador-route";
import { jsonPlayerError } from "@/lib/server/pam-proxy";

export async function POST(req: NextRequest, context: { params: Promise<{ roundId: string }> }) {
  const { roundId } = await context.params;
  if (!AVIADOR_ROUND_ID_PATTERN.test(roundId)) {
    return jsonPlayerError(400, "VOO_INVALIDO", "Identificador de voo inválido.");
  }
  const guard = await requireAviadorPlayer(req, { mutating: true });
  if (!guard.ok) return guard.response;
  try {
    return aviadorJson({ round: await cashOutAviadorFlight(guard.playerId, roundId) });
  } catch (err) {
    return aviadorErrorResponse(err);
  }
}
