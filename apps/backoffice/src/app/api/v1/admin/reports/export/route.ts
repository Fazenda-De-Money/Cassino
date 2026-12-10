import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { handleApiError } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { parseRange, toCsv } from "@/lib/analytics/query";
import { REPORTS, buildReport, isReportKey } from "@/lib/analytics/reports";
import { logAuditEvent } from "@/lib/security/audit";
import { authorizeRequest, getClientIpHash, jsonError } from "@/lib/security/guard";
import { capabilityPermission } from "@/lib/cms/access";

/** Exportação CSV: exige a capacidade do relatório E a de exportação (MFA); toda exportação é auditada. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const key = q.get("report");
  if (!isReportKey(key)) return jsonError(400, "REPORT_UNKNOWN", "Relatório inexistente.");
  const auth = authorizeCapability(req, "reports.export");
  if (!auth.ok) return auth.response;
  const scoped = authorizeRequest(req, { requireAdmin: true, permission: capabilityPermission(REPORTS[key].capability) });
  if (!scoped.ok) return scoped.response;
  try {
    const range = parseRange(q.get("range"), q.get("from"), q.get("to"));
    const rows = buildReport(key, range);
    logAuditEvent(getDb(), {
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      sessionId: auth.actor.sessionId,
      action: "REPORT_EXPORTED",
      resourceType: "report",
      resourceId: key,
      outcome: "SUCCESS",
      ipHash: getClientIpHash(req),
      after: { range, rows: rows.length, format: "csv" },
    });
    return new NextResponse(toCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="relatorio-${key}-${range.from}_${range.to}.csv"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
