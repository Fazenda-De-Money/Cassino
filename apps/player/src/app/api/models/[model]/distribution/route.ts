import { NextResponse } from "next/server";
import { jsonPlayerError } from "@/lib/server/pam-proxy";
import { getModelDistribution } from "@/lib/server/sim-report-client";

export async function GET(_req: Request, context: { params: Promise<{ model: string }> }) {
  const { model } = await context.params;
  if (!/^[a-z0-9_-]{1,48}$/.test(model)) {
    return jsonPlayerError(400, "INVALID_MODEL_ID", "Identificador de modelo inválido.");
  }
  const payload = await getModelDistribution(model);
  if (!payload.distribution) {
    return jsonPlayerError(404, "MODEL_DISTRIBUTION_NOT_FOUND", payload.detail);
  }
  return NextResponse.json(payload);
}
