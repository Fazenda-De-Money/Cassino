import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { handleApiError } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { authFailures, availability, parseRange, summary } from "@/lib/analytics/query";
import { getAnalyticsDb } from "@/lib/analytics/store";
import { sampleIfStale } from "@/lib/analytics/monitor";

export async function GET(req: NextRequest) {
  const auth = authorizeCapability(req, "analytics.read");
  if (!auth.ok) return auth.response;
  try {
    const q = req.nextUrl.searchParams;
    const range = parseRange(q.get("range"), q.get("from"), q.get("to"));
    const an = getAnalyticsDb();
    await sampleIfStale().catch(() => null); // garante amostra recente antes de calcular disponibilidade
    return NextResponse.json({ ...summary(an, range), availability: availability(an, range), authFailures: authFailures(getDb(), range) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
