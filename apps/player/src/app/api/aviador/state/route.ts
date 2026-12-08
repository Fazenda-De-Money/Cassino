import type { NextRequest } from "next/server";
import { getAviadorState } from "@/lib/server/aviador-engine";
import { aviadorErrorResponse, aviadorJson, requireAviadorPlayer } from "@/lib/server/aviador-route";

export async function GET(req: NextRequest) {
  const guard = await requireAviadorPlayer(req, { mutating: false });
  if (!guard.ok) return guard.response;
  try {
    return aviadorJson(await getAviadorState(guard.playerId));
  } catch (err) {
    return aviadorErrorResponse(err);
  }
}
