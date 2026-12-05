import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { mintFinancialCoreToken } from "@/lib/financial-core/token";
import { resolveSafeAdminRedirect } from "@/lib/auth/safe-admin-redirect";
import * as adminDashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as adminSettingsRoute from "@/app/api/v1/admin/settings/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as logoutRoute from "@/app/api/v1/auth/logout/route";
import * as meRoute from "@/app/api/v1/auth/me/route";
import * as refreshRoute from "@/app/api/v1/auth/refresh/route";
import * as registerRoute from "@/app/api/v1/auth/register/route";
import * as pamWalletRoute from "@/app/api/v1/pam/wallet/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("Isolamento Criptográfico, Sessão & Origem 06C (13 Vetores + Audience Guard)", () => {
  let dbFile = "";
  const savedAudience = process.env.FINANCIAL_CORE_TOKEN_AUDIENCE;
  const savedSecret = process.env.FINANCIAL_CORE_TOKEN_SECRET;

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-iso-06c-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    process.env.FINANCIAL_CORE_TOKEN_AUDIENCE = savedAudience;
    process.env.FINANCIAL_CORE_TOKEN_SECRET = savedSecret;
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("Vetor 1, 2 e 3: bloqueia acesso cruzado /api/v1/admin e cookies cz_player_* vs cz_admin_*", async () => {
    const playerJar = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const adminJar = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });

    // 1. Player tentando /api/v1/admin/dashboard no contexto player-bff -> 403
    const pViaBff = await adminDashboardRoute.GET(
      makeScopedReq("/api/v1/admin/dashboard", { scope: "PLAYER", jar: playerJar }),
    );
    expect(pViaBff.status).toBe(403);

    // 2. Cookie cz_player_access enviado para origem admin -> 401
    const pCookieToAdmin = await adminDashboardRoute.GET(
      makeScopedReq("/api/v1/admin/dashboard", {
        scope: "ADMIN",
        headers: { cookie: `cz_player_access=${playerJar.access}` },
      }),
    );
    expect(pCookieToAdmin.status).toBe(401);

    // 2b. Mesmo token cz_player_access injetado no cookie cz_admin_access falha verificação de chave/aud -> 401
    const pJwtInAdminCookie = await adminDashboardRoute.GET(
      makeScopedReq("/api/v1/admin/dashboard", {
        scope: "ADMIN",
        headers: { cookie: `cz_admin_access=${playerJar.access}` },
      }),
    );
    expect(pJwtInAdminCookie.status).toBe(401);

    // 3. Cookie cz_admin_access enviado via player-bff -> 401 (e rejeitado mesmo em cz_player_access)
    const aCookieToPlayer = await pamWalletRoute.GET(
      makeScopedReq("/api/v1/pam/wallet", {
        scope: "PLAYER",
        headers: { cookie: `cz_admin_access=${adminJar.access}` },
      }),
    );
    expect(aCookieToPlayer.status).toBe(401);

    const aJwtInPlayerCookie = await pamWalletRoute.GET(
      makeScopedReq("/api/v1/pam/wallet", {
        scope: "PLAYER",
        headers: { cookie: `cz_player_access=${adminJar.access}` },
      }),
    );
    expect(aJwtInPlayerCookie.status).toBe(401);
  });

  it("Vetor 4, 5 e 6: separa login Player vs Admin e bloqueia /register público administrativo", async () => {
    // 4. Login de PLAYER direto em admin.localhost -> 403
    const playerOnAdmin = await loginRoute.POST(
      makeScopedReq("/api/v1/auth/login", {
        method: "POST",
        scope: "ADMIN",
        body: { email: "player.alpha@lab.igaming.test", password: LAB_DEFAULT_PASSWORD },
      }),
    );
    expect(playerOnAdmin.status).toBe(403);

    // 5. Login de ADMIN/SUPER_ADMIN via player-bff -> 403
    const adminOnPlayer = await loginRoute.POST(
      makeScopedReq("/api/v1/auth/login", {
        method: "POST",
        scope: "PLAYER",
        body: { email: "superadmin@lab.igaming.test", password: LAB_DEFAULT_PASSWORD },
      }),
    );
    expect(adminOnPlayer.status).toBe(403);

    // 6. Cadastro /api/v1/auth/register fora do canal player-bff -> 403 ADMIN_PUBLIC_REGISTRATION_DISABLED
    const regAdmin = await registerRoute.POST(
      makeScopedReq("/api/v1/auth/register", {
        method: "POST",
        scope: "ADMIN",
        body: {
          email: "intruder.admin@lab.igaming.test",
          syntheticHandle: "syn_intruder",
          displayName: "Intruder",
          password: "Strong#Password2026!",
          declaredBirthYear: 1995,
        },
      }),
    );
    expect(regAdmin.status).toBe(403);
    expect((await regAdmin.json()).error.code).toBe("ADMIN_PUBLIC_REGISTRATION_DISABLED");
  });

  it("Vetor 7: falha fechado para admin sem mfa_verified=1 mesmo com admin_require_mfa='false'", async () => {
    const db = getDb();
    db.prepare("UPDATE env_settings SET value = 'false' WHERE key = 'admin_require_mfa'").run();
    const adminJar = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });

    db.prepare("UPDATE sessions SET mfa_verified = 0 WHERE id = ?").run(adminJar.sessionId);
    const res = await adminDashboardRoute.GET(
      makeScopedReq("/api/v1/admin/dashboard", { scope: "ADMIN", jar: adminJar }),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("ADMIN_MFA_REQUIRED");
  });

  it("Vetor 8, 9 e 10: exige Origin/Referer same-origin e x-csrf-token em mutações", async () => {
    const adminJar = await loginScoped("superadmin@lab.igaming.test", { scope: "ADMIN" });

    // 8. Mutação sem Origin e sem Referer -> 403 fail-closed
    const noOrigin = await adminSettingsRoute.PATCH(
      makeScopedReq("/api/v1/admin/settings", {
        method: "PATCH",
        jar: adminJar,
        omitOriginHeader: true,
        body: { key: "lab_banner_enabled", value: "true", justification: "Teste sem origin." },
      }),
    );
    expect(noOrigin.status).toBe(403);

    // 9. Mutação com Origin cross-origin player.localhost -> admin.localhost -> 403
    const crossOrigin = await adminSettingsRoute.PATCH(
      makeScopedReq("/api/v1/admin/settings", {
        method: "PATCH",
        jar: adminJar,
        headers: { origin: "http://player.localhost:3302" },
        body: { key: "lab_banner_enabled", value: "true", justification: "Teste cross origin." },
      }),
    );
    expect(crossOrigin.status).toBe(403);

    // 10. Mutação com CSRF ausente ou divergente -> 403 CSRF_VALIDATION_FAILED
    const badCsrf = await logoutRoute.POST(
      makeScopedReq("/api/v1/auth/logout", {
        method: "POST",
        jar: adminJar,
        headers: { "x-csrf-token": "wrong-csrf-token" },
      }),
    );
    expect(badCsrf.status).toBe(403);
    expect((await badCsrf.json()).error.code).toBe("CSRF_VALIDATION_FAILED");
  });

  it("Vetor 11 e 12: bloqueia refresh cross-context e forjamento de x-corezero-internal-client", async () => {
    const playerJar = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const adminJar = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });

    // 11a. Refresh token PLAYER no contexto ADMIN -> 401
    const pRefreshOnAdmin = await refreshRoute.POST(
      makeScopedReq("/api/v1/auth/refresh", {
        method: "POST",
        scope: "ADMIN",
        headers: { cookie: `cz_admin_refresh=${playerJar.refresh}; cz_admin_csrf=${playerJar.csrf}` },
      }),
    );
    expect(pRefreshOnAdmin.status).toBe(401);

    // 11b. Refresh token ADMIN no contexto PLAYER -> 401
    const aRefreshOnPlayer = await refreshRoute.POST(
      makeScopedReq("/api/v1/auth/refresh", {
        method: "POST",
        scope: "PLAYER",
        headers: { cookie: `cz_player_refresh=${adminJar.refresh}; cz_player_csrf=${adminJar.csrf}` },
      }),
    );
    expect(aRefreshOnPlayer.status).toBe(401);

    // 12. Forjar x-corezero-internal-client com segredo inválido cai no contexto ADMIN (token player rejeitado -> 401)
    const spoofedBff = await meRoute.GET(
      makeScopedReq("/api/v1/auth/me", {
        scope: "PLAYER",
        jar: playerJar,
        headers: {
          "x-corezero-internal-client": "player-bff",
          "x-corezero-internal-auth": "forged-secret-value",
        },
      }),
    );
    expect(spoofedBff.status).toBe(401);
  });

  it("Vetor 13 e Audience Guard: sanitiza redirects inseguros e bloqueia audience divergente no Financial Core", () => {
    expect(resolveSafeAdminRedirect("//evil.test/steal")).toBe("/backoffice");
    expect(resolveSafeAdminRedirect("https://evil.attacker.test/login")).toBe("/backoffice");
    expect(resolveSafeAdminRedirect("/player/wallet")).toBe("/backoffice");
    expect(resolveSafeAdminRedirect("/backoffice/audit?page=2")).toBe("/backoffice/audit?page=2");

    expect(() =>
      mintFinancialCoreToken({
        secret: "0123456789abcdef0123456789abcdef",
        issuer: "core-zero-pam-admin",
        audience: "core-zero-game-engine",
        subject: "usr_admin_01",
        role: "admin",
      }),
    ).toThrow(/FINANCIAL_CORE_AUDIENCE_FORBIDDEN/);
  });
});
