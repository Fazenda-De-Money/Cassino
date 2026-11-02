import { NextResponse } from "next/server";
import { getCatalogModelById } from "@/lib/server/game-engine-client";
import { jsonPlayerError } from "@/lib/server/pam-proxy";

export async function GET(_req: Request, context: { params: Promise<{ model: string }> }) {
  const { model } = await context.params;
  const { catalog, entry } = await getCatalogModelById(model);
  if (!entry) {
    return jsonPlayerError(404, "MODEL_NOT_FOUND", `Modelo '${model}' não existe no catálogo experimental.`);
  }
  return NextResponse.json({
    currency: catalog.currency,
    engineStatus: catalog.engineStatus,
    engineEndpoint: catalog.engineEndpoint,
    checkedAt: catalog.checkedAt,
    item: entry,
  });
}
