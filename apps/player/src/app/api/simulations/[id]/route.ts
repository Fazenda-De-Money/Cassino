import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { jsonPlayerError } from "@/lib/server/pam-proxy";
import { getSimulationReport } from "@/lib/server/sim-report-client";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const access = await requirePlayerGameAccess(req, { mutating: false });
  if (!access.ok) return access.response;

  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    return jsonPlayerError(400, "INVALID_EXPERIMENT_ID", "Identificador de experimento inválido.");
  }
  const payload = await getSimulationReport(id);
  if (!payload.report) {
    return jsonPlayerError(404, "SIMULATION_NOT_FOUND", payload.detail);
  }
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
