import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { AviadorEngineError } from "./aviador-engine";
import { requireAuthenticatedPlayer } from "./auth-session";
import { hasValidDoubleSubmitCsrf, jsonPlayerError, verifyBrowserSameOrigin } from "./pam-proxy";

export { hasValidDoubleSubmitCsrf };

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Toda rota do Aviador exige jogador autenticado no PAM; as que movem saldo (aposta, cash-out e revelação
 * de semente) exigem também mesma origem e token CSRF.
 */
export async function requireAviadorPlayer(
  req: NextRequest,
  opts: { mutating: boolean },
): Promise<{ ok: true; playerId: string } | { ok: false; response: NextResponse }> {
  if (opts.mutating) {
    if (!verifyBrowserSameOrigin(req)) {
      return { ok: false, response: jsonPlayerError(403, "CSRF_ORIGIN_MISMATCH", "Origem de requisição não autorizada.") };
    }
    if (!hasValidDoubleSubmitCsrf(req)) {
      return { ok: false, response: jsonPlayerError(403, "CSRF_TOKEN_INVALIDO", "Token CSRF ausente ou inválido.") };
    }
  }
  const auth = await requireAuthenticatedPlayer(req);
  if (!auth.ok) return auth;
  return { ok: true, playerId: auth.actor.id };
}

export function aviadorJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function aviadorErrorResponse(err: unknown): NextResponse {
  const res =
    err instanceof AviadorEngineError
      ? jsonPlayerError(err.status, err.code, err.message)
      : jsonPlayerError(500, "AVIADOR_ERRO_INTERNO", "Falha inesperada no BFF do Aviador Esmeralda.");
  res.headers.set("cache-control", "no-store");
  return res;
}
