import { NextRequest, NextResponse } from "next/server";
import { resolveAnalyticsConsent } from "@/lib/server/analytics-consent";
import { getPlayerServerConfig } from "@/lib/server/config";

const MAX_BODY = 16 * 1024;
const noStore = { "cache-control": "no-store" };

/** Estado do consentimento para o beacon (o navegador nem enfileira sem consentimento). */
export async function GET(req: NextRequest) {
  const d = await resolveAnalyticsConsent(req);
  return NextResponse.json(d.enabled ? { enabled: true, epoch: d.epoch } : { enabled: false, reason: d.reason }, { headers: noStore });
}

/**
 * Recebe lotes do navegador (sendBeacon) e repassa ao Backoffice pelo BFF interno, somente se o consentimento
 * for válido AGORA e o lote pertencer ao mesmo epoch (revogação/troca de conta descartam filas antigas).
 * Mesma origem; sem cookies/identidade no payload; validação estrita no servidor de analytics.
 */
export async function POST(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse(null, { status: 403 });
  const text = await req.text();
  if (!text || text.length > MAX_BODY) return new NextResponse(null, { status: 413 });
  const consent = await resolveAnalyticsConsent(req);
  if (!consent.enabled || req.nextUrl.searchParams.get("e") !== consent.epoch) {
    return new NextResponse(null, { status: 204, headers: { "x-telemetry-dropped": consent.enabled ? "STALE_EPOCH" : consent.reason } });
  }
  const cfg = getPlayerServerConfig();
  if (!cfg.pamInternalBffSecret) return new NextResponse(null, { status: 204 });
  try {
    const res = await fetch(`${cfg.pamBaseUrl}/api/v1/internal/analytics/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-corezero-internal-client": "player-bff", "x-corezero-internal-auth": cfg.pamInternalBffSecret },
      body: text,
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    await res.body?.cancel();
    return new NextResponse(null, { status: res.ok ? 202 : res.status === 400 ? 400 : 204 });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}
