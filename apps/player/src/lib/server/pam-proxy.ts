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

export function rewriteUpstreamSetCookie(cookieHeader: string): string {
  return cookieHeader.replace(/;\s*Path=\/api\/v1\/auth\b/i, "; Path=/api/auth");
}

function copySetCookies(upstream: Response, target: NextResponse): void {
  const headersObj = upstream.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies = typeof headersObj.getSetCookie === "function" ? headersObj.getSetCookie() : [];
  for (const cookie of setCookies) {
    target.headers.append("set-cookie", rewriteUpstreamSetCookie(cookie));
  }
}

export interface PamRequestResult {
  ok: boolean;
  status: number;
  data: unknown;
  response: NextResponse;
}

export async function forwardToPam(
  req: NextRequest,
  pamPath: string,
  options?: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    bodyText?: string;
    requireSameOrigin?: boolean;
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
  const cookie = req.headers.get("cookie");
  if (cookie) headers.cookie = cookie;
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

  const res = NextResponse.json(parsed, { status: upstream.status });
  copySetCookies(upstream, res);
  return { ok: upstream.ok, status: upstream.status, data: parsed, response: res };
}
