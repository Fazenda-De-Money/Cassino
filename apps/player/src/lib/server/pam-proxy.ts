import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPlayerServerConfig } from "./config";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_PLAYER_HOSTNAMES = new Set(["127.0.0.1", "localhost", "player.localhost", "::1", "[::1]"]);
const ALLOWED_PLAYER_COOKIES = new Set(["cz_player_access", "cz_player_refresh", "cz_player_csrf"]);

export function jsonPlayerError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

function extractHostname(hostHeader: string): string {
  if (hostHeader.startsWith("[")) {
    const end = hostHeader.indexOf("]");
    return end > 0 ? hostHeader.slice(0, end + 1) : hostHeader;
  }
  return hostHeader.split(":")[0] || "";
}

function isSecurePlayerRequest(req?: NextRequest | Request): boolean {
  if (process.env.PLAYER_FORCE_SECURE_COOKIE === "true") return true;
  if (!req) return false;
  if (req.headers.get("x-forwarded-proto") === "https") return true;
  return req.url.startsWith("https://");
}

function parseConfiguredOriginHostname(rawUrl: string | undefined): string | null {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) {
      return null;
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function getAllowedPlayerHostnames(): Set<string> {
  const allowed = new Set(ALLOWED_PLAYER_HOSTNAMES);
  const configuredHost = parseConfiguredOriginHostname(process.env.PLAYER_ORIGIN);
  if (configuredHost) {
    allowed.add(configuredHost);
  }
  return allowed;
}

export function hasValidDoubleSubmitCsrf(req: NextRequest): boolean {
  const header = req.headers.get("x-csrf-token") ?? "";
  const cookie = req.cookies.get("cz_player_csrf")?.value ?? "";
  if (!header || !cookie) return false;
  let decoded = cookie;
  try {
    decoded = decodeURIComponent(cookie);
  } catch {
    // mantém valor bruto
  }
  const compare = (leftStr: string, rightStr: string): boolean => {
    const a = Buffer.from(leftStr);
    const b = Buffer.from(rightStr);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  return compare(header, cookie) || compare(header, decoded);
}

export function verifyBrowserSameOrigin(req: NextRequest): boolean {
  const fetchSite = (req.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const host = req.headers.get("host");
  if (!host || !getAllowedPlayerHostnames().has(extractHostname(host).toLowerCase())) {
    return false;
  }

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const url = new URL(origin);
      return (url.protocol === "http:" || url.protocol === "https:") && url.host === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const url = new URL(referer);
      return (url.protocol === "http:" || url.protocol === "https:") && url.host === host;
    } catch {
      return false;
    }
  }

  // Fail-closed: bloqueia mutações sem Origin nem Referer.
  return false;
}

export function rewriteUpstreamSetCookie(cookieHeader: string, req?: NextRequest | Request): string {
  let out = cookieHeader
    .replace(/^igc_access=/, "cz_player_access=")
    .replace(/^igc_refresh=/, "cz_player_refresh=")
    .replace(/^igc_csrf=/, "cz_player_csrf=")
    .replace(/;\s*Domain=[^;]*/gi, "")
    .replace(/;\s*Path=\/api\/v1\/auth\b/i, "; Path=/api/auth");

  if (isSecurePlayerRequest(req) && !/;\s*Secure\b/i.test(out)) {
    out = `${out}; Secure`;
  }
  return out;
}

/**
 * Encaminha exclusivamente cookies `cz_player_*` host-only, descartando `cz_admin_*` e `igc_*`.
 */
export function translateBrowserCookiesForPam(rawCookieHeader: string | null): string | null {
  if (!rawCookieHeader) return null;
  const filtered: string[] = [];
  for (const part of rawCookieHeader.split(";")) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    if (!ALLOWED_PLAYER_COOKIES.has(name)) continue;
    filtered.push(`${name}=${trimmed.slice(eqIdx + 1)}`);
  }
  return filtered.length > 0 ? filtered.join("; ") : null;
}

export function clearPlayerSessionCookies(res: NextResponse, req?: NextRequest | Request): void {
  const secureAttr = isSecurePlayerRequest(req) ? "; Secure" : "";
  res.headers.append("set-cookie", `cz_player_access=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr}`);
  res.headers.append("set-cookie", `cz_player_refresh=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict${secureAttr}`);
  res.headers.append("set-cookie", `cz_player_csrf=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`);
}

function getUpstreamSetCookies(upstream: Response): string[] {
  const headersObj = upstream.headers as Headers & { getSetCookie?: () => string[] };
  return typeof headersObj.getSetCookie === "function" ? headersObj.getSetCookie() : [];
}

function copySetCookies(setCookies: string[], target: NextResponse, req?: NextRequest | Request): void {
  for (const cookie of setCookies) {
    target.headers.append("set-cookie", rewriteUpstreamSetCookie(cookie, req));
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
  if (!cfg.pamInternalBffSecret) {
    const errRes = jsonPlayerError(503, "PAM_MISCONFIGURED", "PAM_INTERNAL_BFF_SECRET ausente em produção.");
    return { ok: false, status: 503, data: null, response: errRes };
  }

  const targetUrl = `${cfg.pamBaseUrl}${pamPath.startsWith("/") ? pamPath : `/${pamPath}`}`;
  const headers: Record<string, string> = {
    accept: "application/json",
    "x-corezero-internal-client": "player-bff",
    "x-corezero-internal-auth": cfg.pamInternalBffSecret,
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
    const errRes = jsonPlayerError(503, "PAM_UNAVAILABLE", "Serviço PAM indisponível no loopback configurado.");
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
  const res = NextResponse.json(parsed, {
    status: upstream.status,
    headers: { "Cache-Control": "no-store" },
  });
  if (!options?.skipCopySetCookies) {
    copySetCookies(rawSetCookies, res, req);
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
    if (!cfg.pamConfigError && cfg.pamInternalBffSecret && rawCookies.length > 0 && payload?.csrfToken) {
      await fetch(`${cfg.pamBaseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
          cookie: rawCookies.join("; "),
          "x-csrf-token": payload.csrfToken,
          "x-corezero-internal-client": "player-bff",
          "x-corezero-internal-auth": cfg.pamInternalBffSecret,
        },
        signal: AbortSignal.timeout(cfg.timeoutMs),
      }).catch(() => {});
    }
    const denied = jsonPlayerError(
      403,
      "ADMIN_ROLE_FORBIDDEN_IN_PLAYER",
      "Contas administrativas devem acessar exclusivamente admin.localhost:3310.",
    );
    clearPlayerSessionCookies(denied, req);
    return denied;
  }

  copySetCookies(result.rawSetCookies ?? [], result.response, req);
  return result.response;
}
