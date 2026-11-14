import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getPlayerServerConfig } from "./config";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function jsonPlayerError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function verifyBrowserSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const referer = req.headers.get("referer");
  if (!origin && referer && host) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

const PLAYER_TO_PAM_COOKIE_MAP: Record<string, string> = {
  czp_access: "igc_access",
  czp_refresh: "igc_refresh",
  czp_csrf: "igc_csrf",
};

export function rewriteUpstreamSetCookie(cookieHeader: string): string {
  return cookieHeader
    .replace(/^igc_access=/, "czp_access=")
    .replace(/^igc_refresh=/, "czp_refresh=")
    .replace(/^igc_csrf=/, "czp_csrf=")
    .replace(/;\s*Path=\/api\/v1\/auth\b/i, "; Path=/api/auth");
}

/**
 * Traduz exclusivamente cookies prefixados `czp_*` (:3002) para nomes esperados pelo PAM (`igc_*`),
 * descartando quaisquer cookies `igc_*` de sessão administrativa (:3000) no mesmo hostname.
 */
export function translateBrowserCookiesForPam(rawCookieHeader: string | null): string | null {
  if (!rawCookieHeader) return null;
  const translated: string[] = [];
  for (const part of rawCookieHeader.split(";")) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const pamName = PLAYER_TO_PAM_COOKIE_MAP[name];
    if (!pamName) continue;
    translated.push(`${pamName}=${trimmed.slice(eqIdx + 1)}`);
  }
  return translated.length > 0 ? translated.join("; ") : null;
}

export function clearPlayerSessionCookies(res: NextResponse): void {
  res.headers.append("set-cookie", "czp_access=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
  res.headers.append("set-cookie", "czp_refresh=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict");
  res.headers.append("set-cookie", "czp_csrf=; Path=/; Max-Age=0; SameSite=Lax");
}

function getUpstreamSetCookies(upstream: Response): string[] {
  const headersObj = upstream.headers as Headers & { getSetCookie?: () => string[] };
  return typeof headersObj.getSetCookie === "function" ? headersObj.getSetCookie() : [];
}

function copySetCookies(setCookies: string[], target: NextResponse): void {
  for (const cookie of setCookies) {
    target.headers.append("set-cookie", rewriteUpstreamSetCookie(cookie));
  }
}

export interface PamRequestResult {
  ok: boolean;
  status: number;
  data: unknown;
  response: NextResponse;
  rawSetCookies?: string[];
}

export async function forwardToPam(
  req: NextRequest,
  pamPath: string,
  options?: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    bodyText?: string;
    requireSameOrigin?: boolean;
    skipCopySetCookies?: boolean;
  },
): Promise<PamRequestResult> {
  const method = (options?.method ?? req.method).toUpperCase();
  const checkOrigin = options?.requireSameOrigin ?? MUTATING_METHODS.has(method);
  if (checkOrigin && !verifyBrowserSameOrigin(req)) {
    const errRes = jsonPlayerError(403, "CSRF_ORIGIN_MISMATCH", "Origem de requisição não autorizada.");
    return { ok: false, status: 403, data: null, response: errRes };
  }

  const cfg = getPlayerServerConfig();
  if (cfg.pamConfigError) {
    const errRes = jsonPlayerError(503, "PAM_MISCONFIGURED", cfg.pamConfigError);
    return { ok: false, status: 503, data: null, response: errRes };
  }

  const targetUrl = `${cfg.pamBaseUrl}${pamPath.startsWith("/") ? pamPath : `/${pamPath}`}`;
  const headers: Record<string, string> = {
    accept: "application/json",
    origin: new URL(cfg.pamBaseUrl).origin,
  };
  const translatedCookie = translateBrowserCookiesForPam(req.headers.get("cookie"));
  if (translatedCookie) headers.cookie = translatedCookie;
  const csrf = req.headers.get("x-csrf-token");
  if (csrf) headers["x-csrf-token"] = csrf;

  let bodyToSend = options?.bodyText;
  if (bodyToSend === undefined && MUTATING_METHODS.has(method)) {
    const raw = await req.text();
    if (raw.length > 0) bodyToSend = raw;
  }
  if (bodyToSend !== undefined) {
    headers["content-type"] = "application/json";
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method,
      headers,
      body: bodyToSend,
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
  } catch {
    const errRes = jsonPlayerError(503, "PAM_UNAVAILABLE", "Serviço PAM em 127.0.0.1:3000 indisponível.");
    return { ok: false, status: 503, data: null, response: errRes };
  }

  const rawText = await upstream.text();
  let parsed: unknown = {};
  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const errRes = jsonPlayerError(502, "UPSTREAM_INVALID_RESPONSE", "PAM retornou payload não JSON.");
      return { ok: false, status: 502, data: null, response: errRes };
    }
  }

  const rawSetCookies = getUpstreamSetCookies(upstream);
  const res = NextResponse.json(parsed, { status: upstream.status });
  if (!options?.skipCopySetCookies) {
    copySetCookies(rawSetCookies, res);
  }
  return { ok: upstream.ok, status: upstream.status, data: parsed, response: res, rawSetCookies };
}

export async function forwardPlayerOnlyAuthPost(req: NextRequest, pamPath: string): Promise<NextResponse> {
  const result = await forwardToPam(req, pamPath, { method: "POST", skipCopySetCookies: true });
  if (!result.ok) return result.response;

  const payload = result.data as { user?: { role?: string }; csrfToken?: string } | null;
  const role = payload?.user?.role;
  if (role && role !== "PLAYER") {
    const rawCookies = (result.rawSetCookies ?? [])
      .map((line) => line.split(";")[0]?.trim())
      .filter((pair): pair is string => Boolean(pair));
    const cfg = getPlayerServerConfig();
    if (!cfg.pamConfigError && rawCookies.length > 0 && payload?.csrfToken) {
      await fetch(`${cfg.pamBaseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
          cookie: rawCookies.join("; "),
          "x-csrf-token": payload.csrfToken,
          origin: new URL(cfg.pamBaseUrl).origin,
        },
        signal: AbortSignal.timeout(cfg.timeoutMs),
      }).catch(() => {});
    }
    const denied = jsonPlayerError(
      403,
      "ADMIN_ROLE_FORBIDDEN_IN_PLAYER",
      "Contas administrativas devem acessar exclusivamente o Back-Office (:3000).",
    );
    clearPlayerSessionCookies(denied);
    return denied;
  }

  copySetCookies(result.rawSetCookies ?? [], result.response);
  return result.response;
}
