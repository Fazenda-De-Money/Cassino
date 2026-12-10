import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { parseRange } from "@/lib/analytics/query";
import { REPORTS, buildReport, isReportKey } from "@/lib/analytics/reports";
import { jsonError } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const key = q.get("report");
  if (!isReportKey(key)) return jsonError(400, "REPORT_UNKNOWN", "Relatório inexistente.");
  const auth = authorizeCapability(req, REPORTS[key].capability);
  if (!auth.ok) return auth.response;
  try {
    const range = parseRange(q.get("range"), q.get("from"), q.get("to"));
    const rows = buildReport(key, range);
    return NextResponse.json({ report: key, label: REPORTS[key].label, range, rows: rows.slice(0, 500), total: rows.length }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
