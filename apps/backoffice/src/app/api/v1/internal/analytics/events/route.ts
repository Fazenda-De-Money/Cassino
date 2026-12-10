import { NextRequest, NextResponse } from "next/server";
import { BatchSchema } from "@/lib/analytics/events";
import { getAnalyticsDb, ingestEvents, purgeExpired } from "@/lib/analytics/store";
import { sampleIfStale } from "@/lib/analytics/monitor";
import { isVerifiedInternalPlayerBff } from "@/lib/security/csrf";
import { jsonError } from "@/lib/security/guard";

const MAX_BODY = 32 * 1024;
const WINDOW_MS = 60_000;
const MAX_BATCHES_PER_WINDOW = 1200;
const g = globalThis as { __czAnalyticsWindow?: { start: number; n: number } };

/** Ingestão agregada vinda só do BFF do Player (o navegador nunca fala direto com o Backoffice). */
export async function POST(req: NextRequest) {
  if (!isVerifiedInternalPlayerBff(req)) return jsonError(401, "INTERNAL_CLIENT_REQUIRED", "Cliente interno não autenticado.");
  const now = Date.now();
  const w = g.__czAnalyticsWindow && now - g.__czAnalyticsWindow.start < WINDOW_MS ? g.__czAnalyticsWindow : { start: now, n: 0 };
  g.__czAnalyticsWindow = w;
  if (++w.n > MAX_BATCHES_PER_WINDOW) return jsonError(429, "ANALYTICS_RATE_LIMITED", "Limite de ingestão atingido.");
  const text = await req.text();
  if (text.length > MAX_BODY) return jsonError(413, "ANALYTICS_BODY_TOO_LARGE", "Lote acima de 32 KB.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "INVALID_JSON", "Corpo JSON inválido.");
  }
  const batch = BatchSchema.safeParse(body);
  if (!batch.success) return jsonError(400, "ANALYTICS_INVALID_BATCH", "Lote inválido (1 a 25 eventos).");
  const db = getAnalyticsDb();
  const result = ingestEvents(db, batch.data.events);
  purgeExpired(db);
  void sampleIfStale().catch(() => null); // tráfego do Player mantém a série de disponibilidade viva (no máx. 1×/min)
  return NextResponse.json(result, { status: 202 });
}
