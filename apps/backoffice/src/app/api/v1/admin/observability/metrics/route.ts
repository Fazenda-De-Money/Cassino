import { NextRequest, NextResponse } from "next/server";
import { authorizeCapability } from "@/lib/cms/access";
import {
  collectObservabilitySnapshot,
  recordHttpMetric,
  renderPrometheusText,
  resolveCorrelationId,
} from "@/lib/observability/metrics";

export async function GET(req: NextRequest) {
  const started = performance.now();
  const correlationId = resolveCorrelationId(req.headers);
  const auth = authorizeCapability(req, "analytics.read");
  if (!auth.ok) {
    recordHttpMetric("/api/v1/admin/observability/metrics", auth.response.status, performance.now() - started);
    auth.response.headers.set("x-correlation-id", correlationId);
    return auth.response;
  }

  const snapshot = await collectObservabilitySnapshot();
  recordHttpMetric("/api/v1/admin/observability/metrics", 200, performance.now() - started);

  const wantsProm =
    req.nextUrl.searchParams.get("format") === "prometheus" ||
    (req.headers.get("accept") ?? "").includes("text/plain");
  if (wantsProm) {
    return new NextResponse(renderPrometheusText(snapshot), {
      status: 200,
      headers: {
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
        "cache-control": "no-store",
        "x-correlation-id": correlationId,
      },
    });
  }

  return NextResponse.json(
    { correlationId, ...snapshot },
    { headers: { "cache-control": "no-store", "x-correlation-id": correlationId } },
  );
}
