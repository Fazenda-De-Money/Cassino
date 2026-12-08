import type { NextRequest } from "next/server";
import { AVIADOR_MAX_WAIT_MS, AVIADOR_ROUND_ID_PATTERN, getAviadorFlight } from "@/lib/server/aviador-engine";
import { aviadorErrorResponse, aviadorJson, requireAviadorPlayer } from "@/lib/server/aviador-route";
import { jsonPlayerError } from "@/lib/server/pam-proxy";

export async function GET(req: NextRequest, context: { params: Promise<{ roundId: string }> }) {
  const { roundId } = await context.params;
  if (!AVIADOR_ROUND_ID_PATTERN.test(roundId)) {
    return jsonPlayerError(400, "VOO_INVALIDO", "Identificador de voo inválido.");
  }
  const rawWait = req.nextUrl.searchParams.get("wait_ms") ?? "0";
  const waitMs = /^\d{1,5}$/.test(rawWait) ? Number(rawWait) : Number.NaN;
  if (!Number.isInteger(waitMs) || waitMs > AVIADOR_MAX_WAIT_MS) {
    return jsonPlayerError(400, "ESPERA_INVALIDA", `wait_ms deve ser um inteiro entre 0 e ${AVIADOR_MAX_WAIT_MS}.`);
  }

  const guard = await requireAviadorPlayer(req, { mutating: false });
  if (!guard.ok) return guard.response;
  try {
    return aviadorJson({ round: await getAviadorFlight(guard.playerId, roundId, waitMs) });
  } catch (err) {
    return aviadorErrorResponse(err);
  }
}
