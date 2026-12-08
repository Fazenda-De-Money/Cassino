import type { NextRequest } from "next/server";
import { revealAviadorSeed } from "@/lib/server/aviador-engine";
import { aviadorErrorResponse, aviadorJson, requireAviadorPlayer } from "@/lib/server/aviador-route";

export async function POST(req: NextRequest) {
  const guard = await requireAviadorPlayer(req, { mutating: true });
  if (!guard.ok) return guard.response;
  try {
    return aviadorJson(await revealAviadorSeed(guard.playerId));
  } catch (err) {
    return aviadorErrorResponse(err);
  }
}
