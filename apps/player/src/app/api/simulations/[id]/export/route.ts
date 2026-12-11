import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { jsonPlayerError } from "@/lib/server/pam-proxy";
import { exportSimulationReport } from "@/lib/server/sim-report-client";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const access = await requirePlayerGameAccess(req, { mutating: false });
  if (!access.ok) return access.response;

  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    return jsonPlayerError(400, "INVALID_EXPERIMENT_ID", "Identificador de experimento inválido.");
  }
  const formatRaw = (req.nextUrl.searchParams.get("format") ?? "json").toLowerCase();
  if (formatRaw !== "json" && formatRaw !== "csv" && formatRaw !== "jsonl") {
    return jsonPlayerError(400, "INVALID_EXPORT_FORMAT", "Formato suportado: json, csv ou jsonl.");
  }

  const exported = await exportSimulationReport(id, formatRaw);
  if (!exported.ok) {
    return jsonPlayerError(exported.status, "EXPORT_UNAVAILABLE", exported.message);
  }

  return new NextResponse(exported.body, {
    status: 200,
    headers: {
      "content-type": exported.contentType,
      "content-disposition": `attachment; filename="${exported.filename}"`,
      "x-data-origin": exported.dataOrigin,
      "cache-control": "no-store",
    },
  });
}
