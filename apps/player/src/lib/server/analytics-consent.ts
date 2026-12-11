import "server-only";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getPlayerServerConfig } from "@/lib/server/config";
import { forwardToPam } from "@/lib/server/pam-proxy";

/**
 * Consentimento de telemetria opcional, decidido no servidor a cada consulta e a cada lote.
 * Opt-in explícito (`analytics_opt_in = 1`) de um titular autenticado; qualquer outra situação desliga:
 * anônimo, sessão expirada, consentimento ausente/revogado, PAM indisponível, GPC ou DNT.
 * `epoch` = HMAC(user_id | updated_at da preferência): muda ao revogar/reconceder ou trocar de conta,
 * e lotes antigos ainda na fila do navegador são descartados.
 * Monitoramento operacional (sondas de saúde no servidor) e auditoria de segurança não passam por aqui.
 */
export type ConsentDecision = { enabled: true; epoch: string } | { enabled: false; reason: "PRIVACY_SIGNAL" | "NO_SESSION" | "NOT_GRANTED" | "UNAVAILABLE" };

export function privacySignal(req: NextRequest): boolean {
  return req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1";
}

export async function resolveAnalyticsConsent(req: NextRequest): Promise<ConsentDecision> {
  if (privacySignal(req)) return { enabled: false, reason: "PRIVACY_SIGNAL" };
  if (!req.cookies.get("cz_player_access")?.value) return { enabled: false, reason: "NO_SESSION" };
  const secret = getPlayerServerConfig().pamInternalBffSecret;
  if (!secret) return { enabled: false, reason: "UNAVAILABLE" };
  try {
    const res = await forwardToPam(req, "/api/v1/pam/privacy", { method: "GET", skipCopySetCookies: true });
    if (res.status === 401 || res.status === 403) return { enabled: false, reason: "NO_SESSION" };
    const row = (res.data as { privacy?: { user_id?: unknown; analytics_opt_in?: unknown; updated_at?: unknown } } | null)?.privacy;
    if (!res.ok || !row || typeof row.user_id !== "string") return { enabled: false, reason: "UNAVAILABLE" };
    if (row.analytics_opt_in !== 1) return { enabled: false, reason: "NOT_GRANTED" };
    const epoch = crypto.createHmac("sha256", secret).update(`analytics-consent|${row.user_id}|${String(row.updated_at)}`).digest("hex").slice(0, 24);
    return { enabled: true, epoch };
  } catch {
    return { enabled: false, reason: "UNAVAILABLE" };
  }
}
