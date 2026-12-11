import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { getCatalogModelById } from "@/lib/server/game-engine-client";
import { jsonPlayerError } from "@/lib/server/pam-proxy";

export async function GET(req: NextRequest, context: { params: Promise<{ model: string }> }) {
  const { model } = await context.params;
  const { catalog, entry } = await getCatalogModelById(model);
  if (!entry) {
    return jsonPlayerError(404, "MODEL_NOT_FOUND", `Modelo '${model}' não existe no catálogo experimental.`);
  }
  const exposeEndpoint =
    process.env.NODE_ENV !== "production" ||
    process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS === "true" ||
    (await requireAuthenticatedPlayer(req)).ok;

  return NextResponse.json(
    {
      currency: catalog.currency,
      engineStatus: catalog.engineStatus,
      engineEndpoint: exposeEndpoint ? catalog.engineEndpoint : "internal",
      checkedAt: catalog.checkedAt,
      item: entry,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
