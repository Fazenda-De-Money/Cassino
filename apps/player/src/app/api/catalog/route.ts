import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { getExperimentalCatalog } from "@/lib/server/game-engine-client";

export async function GET(req: NextRequest) {
  const catalog = await getExperimentalCatalog();
  const exposeEndpoint =
    process.env.NODE_ENV !== "production" ||
    process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS === "true" ||
    (await requireAuthenticatedPlayer(req)).ok;

  return NextResponse.json(
    exposeEndpoint ? catalog : { ...catalog, engineEndpoint: "internal" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
