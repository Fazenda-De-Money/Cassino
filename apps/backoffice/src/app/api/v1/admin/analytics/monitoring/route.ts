import { NextRequest, NextResponse } from "next/server";
import { authorizeCapability } from "@/lib/cms/access";
import { probeServices, sampleIfStale } from "@/lib/analytics/monitor";
import { availability, parseRange } from "@/lib/analytics/query";
import { getAnalyticsDb } from "@/lib/analytics/store";

/** Estado atual + disponibilidade de hoje. Sem portas, URLs ou credenciais na resposta. */
export async function GET(req: NextRequest) {
  const auth = authorizeCapability(req, "analytics.read");
  if (!auth.ok) return auth.response;
  const db = getAnalyticsDb();
  const samples = (await sampleIfStale()) ?? (await probeServices());
  return NextResponse.json(
    { checkedAt: new Date().toISOString(), services: samples.map(({ service, label, status, latencyMs }) => ({ service, label, status, latencyMs })), availabilityToday: availability(db, parseRange("today", null, null)) },
    { headers: { "cache-control": "no-store" } },
  );
}
