import { NextRequest } from "next/server";
import { expect } from "vitest";
import { getDb } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { ADMIN_COOKIES, PLAYER_COOKIES, resolveInternalBffSecret } from "@/lib/security/csrf";
import type { SessionContext } from "@/lib/security/jwt";
import { deriveLabAdminTotpSecret } from "@/lib/security/lab-totp-seed";
import { generateTotpCode } from "@/lib/security/totp";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as mfaVerifyRoute from "@/app/api/v1/auth/mfa/verify/route";

export interface ScopedSessionJar {
  access: string;
  refresh: string;
  csrf: string;
  userId: string;
  sessionId: string;
  scope: SessionContext;
}

export function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const raw of list) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return out;
}

export function inferScope(
  urlPath: string,
  opts?: { scope?: SessionContext; jar?: Partial<ScopedSessionJar> },
): SessionContext {
  if (opts?.scope) return opts.scope;
  if (opts?.jar?.scope) return opts.jar.scope;
  if (
    urlPath.startsWith("/api/v1/pam") ||
    urlPath.startsWith("/api/v1/rewards") ||
    urlPath.startsWith("/api/v1/auth/register")
  ) {
    return "PLAYER";
  }
  return "ADMIN";
}

export function makeScopedReq(
  urlPath: string,
  opts: {
    method?: string;
    body?: unknown;
    jar?: Partial<ScopedSessionJar>;
    scope?: SessionContext;
    headers?: Record<string, string>;
    omitCsrfHeader?: boolean;
    omitOriginHeader?: boolean;
  } = {},
): NextRequest {
  const method = (opts.method || "GET").toUpperCase();
  const scope = inferScope(urlPath, opts);
  const host = scope === "PLAYER" ? "player.localhost:3302" : "admin.localhost:3310";
  const baseOrigin = `http://${host}`;
  const headers = new Headers(opts.headers);
  if (!headers.has("host")) headers.set("host", host);

  if (scope === "PLAYER") {
    if (!headers.has("x-corezero-internal-client")) headers.set("x-corezero-internal-client", "player-bff");
    if (!headers.has("x-corezero-internal-auth")) {
      const secret = resolveInternalBffSecret();
      if (secret) headers.set("x-corezero-internal-auth", secret);
    }
  } else if (
    method !== "GET" &&
    method !== "HEAD" &&
    method !== "OPTIONS" &&
    !opts.omitOriginHeader &&
    !headers.has("origin") &&
    !headers.has("referer")
  ) {
    headers.set("origin", baseOrigin);
  }

  const names = scope === "PLAYER" ? PLAYER_COOKIES : ADMIN_COOKIES;
  const cookieParts: string[] = [];
  if (opts.jar?.access) cookieParts.push(`${names.access}=${opts.jar.access}`);
  if (opts.jar?.refresh) cookieParts.push(`${names.refresh}=${opts.jar.refresh}`);
  if (opts.jar?.csrf) cookieParts.push(`${names.csrf}=${opts.jar.csrf}`);
  if (cookieParts.length > 0 && !headers.has("cookie")) headers.set("cookie", cookieParts.join("; "));

  if (
    method !== "GET" &&
    method !== "HEAD" &&
    method !== "OPTIONS" &&
    opts.jar?.csrf &&
    !opts.omitCsrfHeader &&
    !headers.has("x-csrf-token")
  ) {
    headers.set("x-csrf-token", opts.jar.csrf);
  }
  if (opts.body !== undefined) headers.set("content-type", "application/json");

  return new NextRequest(`${baseOrigin}${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

export async function loginScoped(
  email: string,
  opts: { password?: string; scope?: SessionContext; totpSecret?: string } = {},
): Promise<ScopedSessionJar> {
  const scope = opts.scope ?? (email.startsWith("player.") ? "PLAYER" : "ADMIN");
  const password = opts.password ?? LAB_DEFAULT_PASSWORD;
  const names = scope === "PLAYER" ? PLAYER_COOKIES : ADMIN_COOKIES;

  let res = await loginRoute.POST(
    makeScopedReq("/api/v1/auth/login", { method: "POST", scope, body: { email, password } }),
  );
  expect(res.status).toBe(200);
  let body = (await res.json()) as {
    mfaRequired?: boolean;
    mfaChallengeToken?: string;
    user?: { id: string };
    sessionId?: string;
    csrfToken?: string;
  };

  if (body.mfaRequired && body.mfaChallengeToken) {
    const db = getDb();
    const user = db.prepare("SELECT id, mfa_last_step FROM users WHERE email = ?").get(email) as
      | { id: string; mfa_last_step: number | null }
      | undefined;
    expect(user).toBeTruthy();
    const currentStep = Math.floor(Date.now() / 30_000);
    const stepOffset = user!.mfa_last_step === currentStep ? 1 : 0;
    const secret = opts.totpSecret ?? deriveLabAdminTotpSecret(user!.id);
    const totpCode = generateTotpCode(secret, Date.now(), stepOffset);

    res = await mfaVerifyRoute.POST(
      makeScopedReq("/api/v1/auth/mfa/verify", {
        method: "POST",
        scope,
        body: { mfaChallengeToken: body.mfaChallengeToken, totpCode },
      }),
    );
    expect(res.status).toBe(200);
    body = (await res.json()) as typeof body;
  }

  const cookies = extractCookies(res);
  return {
    access: cookies[names.access],
    refresh: cookies[names.refresh],
    csrf: cookies[names.csrf] || body.csrfToken || "",
    userId: body.user!.id,
    sessionId: body.sessionId || "",
    scope,
  };
}
