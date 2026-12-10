import { NextRequest, NextResponse } from "next/server";
import { getPlayerServerConfig } from "@/lib/server/config";

const MAX_BODY = 16 * 1024;

/**
 * Recebe lotes do navegador (sendBeacon) e repassa ao Backoffice pelo BFF interno.
 * Mesma origem (sem mudar CSP); sem cookies/identidade no payload; a validação estrita acontece no servidor de analytics.
 */
export async function POST(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse(null, { status: 403 });
  const text = await req.text();
  if (!text || text.length > MAX_BODY) return new NextResponse(null, { status: 413 });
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
