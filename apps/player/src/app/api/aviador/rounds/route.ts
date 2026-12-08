import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  AVIADOR_MAX_CASHOUT_X100,
  AVIADOR_MAX_STAKE_MINOR,
  AVIADOR_MIN_CASHOUT_X100,
  AVIADOR_MIN_STAKE_MINOR,
  startAviadorFlight,
} from "@/lib/server/aviador-engine";
import { aviadorErrorResponse, aviadorJson, requireAviadorPlayer } from "@/lib/server/aviador-route";
import { jsonPlayerError } from "@/lib/server/pam-proxy";

const BetSchema = z
  .object({
    requestId: z.string().uuid(),
    stakeMinor: z
      .number()
      .int()
      .min(AVIADOR_MIN_STAKE_MINOR)
      .max(AVIADOR_MAX_STAKE_MINOR)
      .refine((v) => v % 100 === 0, "A aposta precisa ser múltipla de 1,00 FCRED."),
    autoCashoutX100: z.number().int().min(AVIADOR_MIN_CASHOUT_X100).max(AVIADOR_MAX_CASHOUT_X100).nullable(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const guard = await requireAviadorPlayer(req, { mutating: true });
  if (!guard.ok) return guard.response;

  const parsed = BetSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return jsonPlayerError(400, "APOSTA_INVALIDA", "Aposta inválida: confira o valor e o cash-out automático.");
  }
  try {
    const round = await startAviadorFlight(guard.playerId, {
      roundId: `avi-${parsed.data.requestId.toLowerCase()}`,
      stakeMinor: parsed.data.stakeMinor,
      autoCashoutX100: parsed.data.autoCashoutX100,
    });
    return aviadorJson({ round });
  } catch (err) {
    return aviadorErrorResponse(err);
  }
}
