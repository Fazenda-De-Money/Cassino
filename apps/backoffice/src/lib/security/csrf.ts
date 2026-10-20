import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const ACCESS_COOKIE = "igc_access";
export const REFRESH_COOKIE = "igc_refresh";
export const CSRF_COOKIE = "igc_csrf";

function isHttpsRequest(req?: NextRequest | Request): boolean {
  if (process.env.IGC_FORCE_SECURE_COOKIE === "true") return true;
  if (!req) return false;
  const proto = req.headers.get("x-forwarded-proto");
  if (proto === "https") return true;
  return req.url.startsWith("https://");
}

export function setAuthCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string; csrfToken: string },
  req?: NextRequest | Request,
): void {
  const secure = isHttpsRequest(req);
  res.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 15,
  });
  res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/api/v1/auth",
    maxAge: 60 * 60 * 12,
  });
  res.cookies.set(CSRF_COOKIE, tokens.csrfToken, {
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export function clearAuthCookies(res: NextResponse, req?: NextRequest | Request): void {
  const secure = isHttpsRequest(req);
  res.cookies.set(ACCESS_COOKIE, "", { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/api/v1/auth",
    maxAge: 0,
  });
  res.cookies.set(CSRF_COOKIE, "", { httpOnly: false, sameSite: "lax", secure, path: "/", maxAge: 0 });
}

export function verifySameOriginHeaders(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host !== host) {
        return false;
      }
    } catch {
      return false;
    }
    return true;
  }

  const referer = req.headers.get("referer");
  if (!origin && referer && host) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.host !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

export function verifyCsrfRequest(req: NextRequest, expectedSessionCsrf: string): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  if (!verifySameOriginHeaders(req)) {
    return false;
  }

  const headerToken = req.headers.get("x-csrf-token") || "";
  const cookieToken = req.cookies.get(CSRF_COOKIE)?.value || "";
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
