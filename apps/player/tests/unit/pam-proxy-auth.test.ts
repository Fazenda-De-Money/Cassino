import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateLoopbackBaseUrl } from "@/lib/server/config";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import {
  forwardPlayerOnlyAuthPost,
  forwardToPam,
  rewriteUpstreamSetCookie,
  translateBrowserCookiesForPam,
  verifyBrowserSameOrigin,
} from "@/lib/server/pam-proxy";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.PAM_BASE_URL;
  delete process.env.PLAYER_ORIGIN;
  delete process.env.PLAYER_ALLOWED_INTERNAL_HOSTS;
  vi.restoreAllMocks();
});

describe("PAM BFF Proxy & Auth Session Guard", () => {
  it("bloqueia URLs fora de loopback para evitar SSRF", () => {
    expect(validateLoopbackBaseUrl("http://127.0.0.1:3000").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://localhost:8080").ok).toBe(true);
    const ext = validateLoopbackBaseUrl("https://evil.example.com");
    expect(ext.ok).toBe(false);
    const cred = validateLoopbackBaseUrl("http://user:pass@127.0.0.1:3000");
    expect(cred.ok).toBe(false);
  });

  it("isola cookies cz_player_* sem Domain, reescreve Path=/api/auth e aplica Secure em HTTPS", () => {
    const raw = "cz_player_refresh=abc123; Domain=.localhost; Path=/api/v1/auth; HttpOnly; SameSite=Strict";
    expect(rewriteUpstreamSetCookie(raw)).toBe("cz_player_refresh=abc123; Path=/api/auth; HttpOnly; SameSite=Strict");
    expect(rewriteUpstreamSetCookie("igc_access=t1; Path=/; HttpOnly")).toBe("cz_player_access=t1; Path=/; HttpOnly");
    process.env.PLAYER_FORCE_SECURE_COOKIE = "true";
    expect(rewriteUpstreamSetCookie("cz_player_csrf=c1; Path=/")).toBe("cz_player_csrf=c1; Path=/; Secure");
    delete process.env.PLAYER_FORCE_SECURE_COOKIE;
  });

  it("translateBrowserCookiesForPam descarta cz_admin_* e igc_* encaminhando apenas cz_player_*", () => {
    const rawBrowserCookie =
      "cz_admin_access=adm; igc_access=legacy; cz_player_access=player_jwt; cz_player_csrf=player_csrf; other=1";
    expect(translateBrowserCookiesForPam(rawBrowserCookie)).toBe("cz_player_access=player_jwt; cz_player_csrf=player_csrf");
    expect(translateBrowserCookiesForPam("cz_admin_access=admin_only; igc_csrf=admin_csrf")).toBeNull();
  });

  it("rejeita mutação sem Origin nem Referer (CSRF fail-closed)", async () => {
    const req = new NextRequest("http://player.localhost:3302/api/auth/logout", {
      method: "POST",
      headers: { host: "player.localhost:3302" },
    });
    const res = await forwardToPam(req, "/api/v1/auth/logout");
    expect(res.ok).toBe(false);
    expect(res.status).toBe(403);
  });

  it("bloqueia papéis administrativos em Player login e requireAuthenticatedPlayer (403 ADMIN_ROLE_FORBIDDEN_IN_PLAYER)", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          mfaRequired: false,
          user: { id: "usr-admin-1", role: "SUPER_ADMIN", status: "ACTIVE" },
          csrfToken: "csrf-1",
        }),
        { status: 200, headers: { "content-type": "application/json", "set-cookie": "igc_access=admin-tok; Path=/; HttpOnly" } },
      ),
    ) as unknown as typeof fetch;

    const loginReq = new NextRequest("http://127.0.0.1:3002/api/auth/login", {
      method: "POST",
      headers: { host: "127.0.0.1:3002", origin: "http://127.0.0.1:3002" },
      body: JSON.stringify({ email: "admin@corezero.local", password: "synthetic-not-real" }),
    });
    const loginRes = await forwardPlayerOnlyAuthPost(loginReq, "/api/v1/auth/login");
    expect(loginRes.status).toBe(403);
    const deniedBody = await loginRes.json();
    expect(deniedBody.error.code).toBe("ADMIN_ROLE_FORBIDDEN_IN_PLAYER");

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          actor: {
            id: "usr-sup-1",
            email: "sup@corezero.local",
            syntheticHandle: "sup1",
            displayName: "Support",
            role: "SUPPORT",
            status: "ACTIVE",
            sessionId: "sess-sup",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sessionRes = await requireAuthenticatedPlayer(new NextRequest("http://127.0.0.1:3002/api/wallet"));
    expect(sessionRes.ok).toBe(false);
    if (!sessionRes.ok) expect(sessionRes.response.status).toBe(403);
  });

  it("rejeita mutação com divergência entre Origin e Host (CSRF)", async () => {
    const req = new NextRequest("http://127.0.0.1:3002/api/auth/logout", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3002",
        origin: "http://attacker.local:9999",
      },
    });
    const res = await forwardToPam(req, "/api/v1/auth/logout");
    expect(res.ok).toBe(false);
    expect(res.status).toBe(403);
  });

  it("retorna 503 PAM_UNAVAILABLE quando PAM local está fora do ar", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED")) as unknown as typeof fetch;
    const req = new NextRequest("http://127.0.0.1:3002/api/auth/me", { method: "GET" });
    const res = await forwardToPam(req, "/api/v1/auth/me");
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
    const body = await res.response.json();
    expect(body.error.code).toBe("PAM_UNAVAILABLE");
  });

  it("retorna 502 UPSTREAM_INVALID_RESPONSE se PAM devolver corpo não JSON", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("<html>bad</html>", { status: 200 })) as unknown as typeof fetch;
    const req = new NextRequest("http://127.0.0.1:3002/api/auth/me", { method: "GET" });
    const res = await forwardToPam(req, "/api/v1/auth/me");
    expect(res.status).toBe(502);
    const body = await res.response.json();
    expect(body.error.code).toBe("UPSTREAM_INVALID_RESPONSE");
  });

  it("bloqueia BOLA cross-account e contas suspensas/autoexcluídas", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          actor: {
            id: "usr-player-1",
            email: "p1@corezero.local",
            syntheticHandle: "p1",
            displayName: "Player One",
            role: "PLAYER",
            status: "ACTIVE",
            sessionId: "sess-1",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const reqBola = new NextRequest("http://127.0.0.1:3002/api/wallet?userId=usr-player-2", { method: "GET" });
    const bola = await requireAuthenticatedPlayer(reqBola, { requestedOwnerId: "usr-player-2" });
    expect(bola.ok).toBe(false);
    if (!bola.ok) expect(bola.response.status).toBe(403);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          actor: {
            id: "usr-player-1",
            email: "p1@corezero.local",
            syntheticHandle: "p1",
            displayName: "Player One",
            role: "PLAYER",
            status: "SELF_EXCLUDED",
            sessionId: "sess-1",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const reqSusp = new NextRequest("http://127.0.0.1:3002/api/wallet", { method: "GET" });
    const susp = await requireAuthenticatedPlayer(reqSusp);
    expect(susp.ok).toBe(false);
    if (!susp.ok) expect(susp.response.status).toBe(403);
  });

  it("aceita PLAYER_ORIGIN configurado para mutações same-origin e continua bloqueando origens externas", () => {
    process.env.PLAYER_ORIGIN = "https://player.in100tiva.com";

    const okReq = new NextRequest("https://player.in100tiva.com/api/auth/register", {
      method: "POST",
      headers: {
        host: "player.in100tiva.com",
        origin: "https://player.in100tiva.com",
      },
    });
    expect(verifyBrowserSameOrigin(okReq)).toBe(true);

    const evilOriginReq = new NextRequest("https://player.in100tiva.com/api/auth/register", {
      method: "POST",
      headers: {
        host: "player.in100tiva.com",
        origin: "https://evil.example.com",
      },
    });
    expect(verifyBrowserSameOrigin(evilOriginReq)).toBe(false);

    const noOriginReq = new NextRequest("https://player.in100tiva.com/api/auth/register", {
      method: "POST",
      headers: {
        host: "player.in100tiva.com",
      },
    });
    expect(verifyBrowserSameOrigin(noOriginReq)).toBe(false);
  });

  it("aceita hostname de serviço Docker interno em PLAYER_ALLOWED_INTERNAL_HOSTS mantendo proteção anti-SSRF", () => {
    process.env.PLAYER_ALLOWED_INTERNAL_HOSTS = "pam, 169.254.169.254, evil.example.com";

    expect(validateLoopbackBaseUrl("http://pam:3310").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://169.254.169.254/latest").ok).toBe(false);
    expect(validateLoopbackBaseUrl("https://evil.example.com").ok).toBe(false);
  });
});
