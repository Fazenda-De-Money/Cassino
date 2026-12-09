import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { SessionContext } from "@/lib/security/jwt";

export const ADMIN_COOKIES = {
  access: "cz_admin_access",
  refresh: "cz_admin_refresh",
  csrf: "cz_admin_csrf",
} as const;

export const PLAYER_COOKIES = {
  access: "cz_player_access",
  refresh: "cz_player_refresh",
  csrf: "cz_player_csrf",
} as const;

export const ACCESS_COOKIE = ADMIN_COOKIES.access;
export const REFRESH_COOKIE = ADMIN_COOKIES.refresh;
export const CSRF_COOKIE = ADMIN_COOKIES.csrf;

const ALLOWED_LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "admin.localhost", "player.localhost", "::1", "[::1]"]);
const TEST_EPHEMERAL_KEY_SLOT = "__czPamTestBffSecret";

export function getCookiesForContext(context: SessionContext) {
  return context === "PLAYER" ? PLAYER_COOKIES : ADMIN_COOKIES;
}

export function resolveInternalBffSecret(): string | null {
  const configured = (process.env.PAM_INTERNAL_BFF_SECRET || "").trim();
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "test") {
    const g = globalThis as Record<string, unknown>;
    if (typeof g[TEST_EPHEMERAL_KEY_SLOT] !== "string") {
      g[TEST_EPHEMERAL_KEY_SLOT] = crypto.randomBytes(32).toString("hex");
    }
    return g[TEST_EPHEMERAL_KEY_SLOT] as string;
  }
  return null;
}

export function isVerifiedInternalPlayerBff(req: NextRequest | Request): boolean {
  if (req.headers.get("x-corezero-internal-client") !== "player-bff") {
    return false;
  }
  const expected = resolveInternalBffSecret();
  const provided = (req.headers.get("x-corezero-internal-auth") || "").trim();
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function resolveRequestContext(req: NextRequest | Request): SessionContext {
  return isVerifiedInternalPlayerBff(req) ? "PLAYER" : "ADMIN";
}

function isHttpsRequest(req?: NextRequest | Request): boolean {
  if (process.env.IGC_FORCE_SECURE_COOKIE === "true") return true;
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto");
  if (proto === "https") return true;
  return req.url.startsWith("https://");
}

function extractHostname(hostHeader: string): string {
  if (hostHeader.startsWith("[")) {
    const end = hostHeader.indexOf("]");
    return end > 0 ? hostHeader.slice(0, end + 1) : hostHeader;
  }
  return hostHeader.split(":")[0] || "";
}

export function setAuthCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string; csrfToken: string },
  req?: NextRequest | Request,
  context: SessionContext = "ADMIN",
): void {
  const secure = isHttpsRequest(req);
  const names = getCookiesForContext(context);
  const baseSameSite = context === "ADMIN" ? "strict" : "lax";

  res.cookies.set(names.access, tokens.accessToken, {
    httpOnly: true,
    sameSite: baseSameSite,
    secure,
    path: "/",
    maxAge: 60 * 15,
  });
  res.cookies.set(names.refresh, tokens.refreshToken, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/api/v1/auth",
    maxAge: 60 * 60 * 12,
  });
  res.cookies.set(names.csrf, tokens.csrfToken, {
    httpOnly: false,
    sameSite: baseSameSite,
    secure,
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export function clearAuthCookies(
  res: NextResponse,
  req?: NextRequest | Request,
  context: SessionContext = "ADMIN",
): void {
  const secure = isHttpsRequest(req);
  const names = getCookiesForContext(context);
  const baseSameSite = context === "ADMIN" ? "strict" : "lax";

  res.cookies.set(names.access, "", { httpOnly: true, sameSite: baseSameSite, secure, path: "/", maxAge: 0 });
  res.cookies.set(names.refresh, "", { httpOnly: true, sameSite: "strict", secure, path: "/api/v1/auth", maxAge: 0 });
  res.cookies.set(names.csrf, "", { httpOnly: false, sameSite: baseSameSite, secure, path: "/", maxAge: 0 });
}

function parseConfiguredAdminOriginHostname(rawUrl: string | undefined): string | null {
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

export function getAllowedBackofficeHostnames(): Set<string> {
  const allowed = new Set(ALLOWED_LOOPBACK_HOSTNAMES);
  const configuredHost = parseConfiguredAdminOriginHostname(process.env.ADMIN_ORIGIN);
  if (configuredHost) {
    allowed.add(configuredHost);
  }
  return allowed;
}

export function verifySameOriginHeaders(req: NextRequest): boolean {
  if (isVerifiedInternalPlayerBff(req)) {
    return true;
  }
  const fetchSite = (req.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const host = req.headers.get("host");
  if (!host || !getAllowedBackofficeHostnames().has(extractHostname(host).toLowerCase())) {
    return false;
  }

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      return (originUrl.protocol === "http:" || originUrl.protocol === "https:") && originUrl.host === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refUrl = new URL(referer);
      return (refUrl.protocol === "http:" || refUrl.protocol === "https:") && refUrl.host === host;
    } catch {
      return false;
    }
  }

  // Rejeita fail-closed quando ambos Origin e Referer estão ausentes.
  return false;
}

export function verifyCsrfRequest(
  req: NextRequest,
  expectedSessionCsrf: string,
  context: SessionContext = "ADMIN",
): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  if (!verifySameOriginHeaders(req)) {
    return false;
  }

  const names = getCookiesForContext(context);
  const headerToken = req.headers.get("x-csrf-token") || "";
  const cookieToken = req.cookies.get(names.csrf)?.value || "";
  if (!headerToken || !cookieToken || !expectedSessionCsrf) {
    return false;
  }

  const a = Buffer.from(headerToken);
  const b = Buffer.from(cookieToken);
  const c = Buffer.from(expectedSessionCsrf);
  if (a.length !== b.length || a.length !== c.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b) && crypto.timingSafeEqual(a, c);
}
