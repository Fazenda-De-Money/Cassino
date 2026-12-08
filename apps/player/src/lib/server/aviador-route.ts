import "server-only";

import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AviadorEngineError } from "./aviador-engine";
import { requireAuthenticatedPlayer } from "./auth-session";
import { jsonPlayerError, verifyBrowserSameOrigin } from "./pam-proxy";

const NO_STORE = { "cache-control": "no-store" } as const;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Double-submit: o cookie `cz_player_csrf` (emitido pelo PAM no login) precisa voltar no cabeçalho `x-csrf-token`. */
export function hasValidDoubleSubmitCsrf(req: NextRequest): boolean {
  const header = req.headers.get("x-csrf-token") ?? "";
  const cookie = req.cookies.get("cz_player_csrf")?.value ?? "";
  if (!header || !cookie) return false;
  let decoded = cookie;
  try {
    decoded = decodeURIComponent(cookie);
  } catch {
    // mantém o valor bruto
  }
  return safeEqual(header, cookie) || safeEqual(header, decoded);
}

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
