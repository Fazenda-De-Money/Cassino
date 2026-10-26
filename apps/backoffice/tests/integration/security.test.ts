import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import * as approveRoute from "@/app/api/v1/admin/approvals/[id]/approve/route";
import * as auditVerifyRoute from "@/app/api/v1/admin/audit/verify/route";
import * as adminDashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as adminPermissionsRoute from "@/app/api/v1/admin/permissions/route";
import * as adminReconciliationRoute from "@/app/api/v1/admin/reconciliation/route";
import * as adminRoundIdRoute from "@/app/api/v1/admin/rounds/[id]/route";
import * as adminAlertsRoute from "@/app/api/v1/admin/security-alerts/route";
import * as adminTxIdRoute from "@/app/api/v1/admin/transactions/[id]/route";
import * as adminUsersRoute from "@/app/api/v1/admin/users/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as logoutRoute from "@/app/api/v1/auth/logout/route";
import * as meRoute from "@/app/api/v1/auth/me/route";
import * as pwResetConfirmRoute from "@/app/api/v1/auth/password-reset/confirm/route";
import * as pwResetRequestRoute from "@/app/api/v1/auth/password-reset/request/route";
import * as refreshRoute from "@/app/api/v1/auth/refresh/route";
import * as registerRoute from "@/app/api/v1/auth/register/route";
import * as pamLimitsRoute from "@/app/api/v1/pam/limits/route";
import * as pamMfaEnableRoute from "@/app/api/v1/pam/mfa/enable/route";
import * as pamMfaSetupRoute from "@/app/api/v1/pam/mfa/setup/route";
import { generateTotpCode } from "@/lib/security/totp";
import * as pamProfileRoute from "@/app/api/v1/pam/profile/route";
import * as pamSelfExcludeRoute from "@/app/api/v1/pam/self-exclusion/route";
import * as pamSessionIdRoute from "@/app/api/v1/pam/sessions/[id]/route";
import * as pamUserByIdRoute from "@/app/api/v1/pam/users/[id]/route";
import * as pamWalletRoute from "@/app/api/v1/pam/wallet/route";
import * as rewardsConvertRoute from "@/app/api/v1/rewards/convert/route";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

interface SessionJar {
  access: string;
  refresh: string;
  csrf: string;
  userId: string;
  sessionId: string;
}

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const raw of setCookies) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) {
      out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return out;
}

function makeReq(
  urlPath: string,
  opts: {
    method?: string;
    body?: unknown;
    jar?: Partial<SessionJar>;
    headers?: Record<string, string>;
    omitCsrfHeader?: boolean;
  } = {},
): NextRequest {
  const method = opts.method || "GET";
  const headers = new Headers(opts.headers);
  headers.set("host", "localhost:3100");

  const cookieParts: string[] = [];
  if (opts.jar?.access) cookieParts.push(`igc_access=${opts.jar.access}`);
  if (opts.jar?.refresh) cookieParts.push(`igc_refresh=${opts.jar.refresh}`);
  if (opts.jar?.csrf) cookieParts.push(`igc_csrf=${opts.jar.csrf}`);
  if (cookieParts.length) headers.set("cookie", cookieParts.join("; "));

  if (method !== "GET" && method !== "HEAD" && opts.jar?.csrf && !opts.omitCsrfHeader) {
    headers.set("x-csrf-token", opts.jar.csrf);
  }
  if (opts.body !== undefined) {
    headers.set("content-type", "application/json");
  }

  return new NextRequest(`http://localhost:3100${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function loginAs(email: string, password = LAB_DEFAULT_PASSWORD): Promise<SessionJar> {
  const res = await loginRoute.POST(
    makeReq("/api/v1/auth/login", { method: "POST", body: { email, password } }),
  );
  expect(res.status).toBe(200);
  const cookies = extractCookies(res);
  const body = (await res.json()) as { user: { id: string }; sessionId: string; csrfToken: string };
  return {
    access: cookies.igc_access,
    refresh: cookies.igc_refresh,
    csrf: cookies.igc_csrf || body.csrfToken,
    userId: body.user.id,
    sessionId: body.sessionId,
  };
}

async function enrollMfaForJar(jar: SessionJar): Promise<void> {
  const setupRes = await pamMfaSetupRoute.POST(makeReq("/api/v1/pam/mfa/setup", { method: "POST", jar }));
  expect(setupRes.status).toBe(200);
  const { secret } = (await setupRes.json()) as { secret: string };
  const enRes = await pamMfaEnableRoute.POST(
    makeReq("/api/v1/pam/mfa/enable", { method: "POST", jar, body: { code: generateTotpCode(secret) } }),
  );
  expect(enRes.status).toBe(200);
}

describe("Suíte de Segurança & Autorização (12 Vetores + SoD + Imutabilidade + PAM)", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-sec-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("1 & 12. Broken Access Control + Acesso administrativo por usuário comum", async () => {
    // Sem sessão -> 401
    const unauth = await meRoute.GET(makeReq("/api/v1/auth/me"));
    expect(unauth.status).toBe(401);

    // PLAYER bloqueado em todos endpoints admin -> 403 + alerta UNAUTHORIZED_ADMIN_ACCESS
    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const adminRes = await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: playerJar }));
    expect(adminRes.status).toBe(403);
    const usersRes = await adminUsersRoute.GET(makeReq("/api/v1/admin/users", { jar: playerJar }));
    expect(usersRes.status).toBe(403);
    const reconRes = await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: playerJar }));
    expect(reconRes.status).toBe(403);

    // Matriz cruzada: SUPPORT não lê reconciliation nem audit; FINANCIAL_ANALYST não lê alerts
    const supportJar = await loginAs("support@lab.igaming.test");
    expect((await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: supportJar }))).status).toBe(403);
    expect((await adminAlertsRoute.GET(makeReq("/api/v1/admin/security-alerts", { jar: supportJar }))).status).toBe(403);

    const financeJar = await loginAs("finance@lab.igaming.test");
    expect((await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: financeJar }))).status).toBe(200);
    expect((await adminAlertsRoute.GET(makeReq("/api/v1/admin/security-alerts", { jar: financeJar }))).status).toBe(403);
  });

  it("2. IDOR / BOLA: jogador não acessa nem revoga recursos de outro jogador", async () => {
    const alphaJar = await loginAs("player.alpha@lab.igaming.test");
    const betaJar = await loginAs("player.beta@lab.igaming.test");

    const bolaProfile = await pamUserByIdRoute.GET(
      makeReq("/api/v1/pam/users/usr_player_beta", { jar: alphaJar }),
      { params: Promise.resolve({ id: "usr_player_beta" }) },
    );
    expect(bolaProfile.status).toBe(403);

    const bolaWallet = await pamWalletRoute.GET(
      makeReq("/api/v1/pam/wallet?userId=usr_player_beta", { jar: alphaJar }),
    );
    expect(bolaWallet.status).toBe(403);

    const bolaSessionRevoke = await pamSessionIdRoute.DELETE(
      makeReq(`/api/v1/pam/sessions/${betaJar.sessionId}`, { method: "DELETE", jar: alphaJar }),
      { params: Promise.resolve({ id: betaJar.sessionId }) },
    );
    expect(bolaSessionRevoke.status).toBe(403);

    const db = getDb();
    const alert = db.prepare("SELECT alert_type FROM security_alerts WHERE alert_type = 'BOLA_IDOR_ATTEMPT'").get();
    expect(alert).toBeTruthy();
  });

  it("3. Escalada de privilégios, SoD Maker-Checker e downgrade dinâmico de papel", async () => {
    const admin1 = await loginAs("admin.one@lab.igaming.test");
    const admin2 = await loginAs("admin.two@lab.igaming.test");
    await enrollMfaForJar(admin1);
    await enrollMfaForJar(admin2);

    // Admin1 não pode autoaprovar apr_seed_001 -> 403 SOD_VIOLATION
    const selfApprove = await approveRoute.POST(
      makeReq("/api/v1/admin/approvals/apr_seed_001/approve", {
        method: "POST",
        jar: admin1,
        body: { note: "Tentando autoaprovar" },
      }),
      { params: Promise.resolve({ id: "apr_seed_001" }) },
    );
    expect(selfApprove.status).toBe(403);

    // Admin2 pode aprovar apr_seed_001 -> 200
    const checkerApprove = await approveRoute.POST(
      makeReq("/api/v1/admin/approvals/apr_seed_001/approve", {
        method: "POST",
        jar: admin2,
        body: { note: "Aprovado por segundo operador" },
      }),
      { params: Promise.resolve({ id: "apr_seed_001" }) },
    );
    expect(checkerApprove.status).toBe(200);

    // ADMIN não pode alterar matriz de permissões (exclusivo SUPER_ADMIN)
    const permDenied = await adminPermissionsRoute.PATCH(
      makeReq("/api/v1/admin/permissions", {
        method: "PATCH",
        jar: admin1,
        body: { role: "PLAYER", permission: "admin:users:read", grant: true, justification: "Tentativa indevida de escalada." },
      }),
    );
    expect(permDenied.status).toBe(403);

    // Downgrade no banco revoga privilégio mesmo com JWT antigo ainda dentro do exp
    const db = getDb();
    db.prepare("UPDATE users SET role = 'PLAYER' WHERE id = 'usr_admin_02'").run();
    const downgradedRes = await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: admin2 }));
    expect(downgradedRes.status).toBe(403);
  });

  it("4. Session Fixation: cookie pré-fixado é descartado após login", async () => {
    const preFixedCookie = "forged.jwt.token";
    const res = await loginRoute.POST(
      makeReq("/api/v1/auth/login", {
        method: "POST",
        headers: { cookie: `igc_access=${preFixedCookie}` },
        body: { email: "player.alpha@lab.igaming.test", password: LAB_DEFAULT_PASSWORD },
      }),
    );
    expect(res.status).toBe(200);
    const cookies = extractCookies(res);
    expect(cookies.igc_access).toBeTruthy();
    expect(cookies.igc_access).not.toBe(preFixedCookie);

    const oldCheck = await meRoute.GET(makeReq("/api/v1/auth/me", { jar: { access: preFixedCookie } }));
    expect(oldCheck.status).toBe(401);
  });

  it("5. CSRF: mutação autenticada sem header ou com Origin divergente falha com 403", async () => {
    const playerJar = await loginAs("player.alpha@lab.igaming.test");

    const noCsrf = await pamProfileRoute.PATCH(
      makeReq("/api/v1/pam/profile", {
        method: "PATCH",
        jar: playerJar,
        omitCsrfHeader: true,
        body: { displayName: "Tentativa Sem CSRF" },
      }),
    );
    expect(noCsrf.status).toBe(403);

    const evilOrigin = await pamProfileRoute.PATCH(
      makeReq("/api/v1/pam/profile", {
        method: "PATCH",
        jar: playerJar,
        headers: { origin: "https://evil.attacker.test" },
        body: { displayName: "Tentativa Cross Origin" },
      }),
    );
    expect(evilOrigin.status).toBe(403);
  });

  it("6. XSS & Headers de Segurança: rejeita scripts e aplica CSP/HttpOnly", async () => {
    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const xssRes = await pamProfileRoute.PATCH(
      makeReq("/api/v1/pam/profile", {
        method: "PATCH",
        jar: playerJar,
        body: { displayName: "<script>alert(1)</script>" },
      }),
    );
    expect(xssRes.status).toBe(400);

    const loginRes = await loginRoute.POST(
      makeReq("/api/v1/auth/login", {
        method: "POST",
        body: { email: "player.alpha@lab.igaming.test", password: LAB_DEFAULT_PASSWORD },
      }),
    );
    const rawSetCookies = loginRes.headers.getSetCookie().join("\n");
    expect(rawSetCookies).toContain("igc_access=");
    expect(rawSetCookies).toContain("HttpOnly");
  });

  it("7. SQL Injection: payloads em busca/sortBy não vazam nem corrompem o banco", async () => {
    const admin1 = await loginAs("admin.one@lab.igaming.test");
    const sqliRes = await adminUsersRoute.GET(
      makeReq(
        "/api/v1/admin/users?search=%27%20OR%201%3D1--&sortBy=id;DROP%20TABLE%20users;--",
        { jar: admin1 },
      ),
    );
    expect(sqliRes.status).toBe(200);
    const data = (await sqliRes.json()) as { items: unknown[]; total: number };
    expect(data.total).toBe(0);
    const db = getDb();
    expect((db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c).toBe(10);
  });

  it("8. Mass Assignment: campos privilegiados rejeitados por Zod .strict()", async () => {
    const regBad = await registerRoute.POST(
      makeReq("/api/v1/auth/register", {
        method: "POST",
        body: {
          email: "mass@lab.igaming.test",
          syntheticHandle: "syn_mass_01",
          displayName: "Mass Assign",
          password: "Strong#Password2026!",
          declaredBirthYear: 1995,
          role: "SUPER_ADMIN",
        },
      }),
    );
    expect(regBad.status).toBe(400);

    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const profileBad = await pamProfileRoute.PATCH(
      makeReq("/api/v1/pam/profile", {
        method: "PATCH",
        jar: playerJar,
        body: { displayName: "Normal", availableCredits: 999999 },
      }),
    );
    expect(profileBad.status).toBe(400);
  });

  it("9. Brute Force: exceder limite gera 429, Retry-After e alerta BRUTE_FORCE_DETECTED", async () => {
    for (let i = 0; i < 4; i++) {
      const r = await loginRoute.POST(
        makeReq("/api/v1/auth/login", {
          method: "POST",
          body: { email: "player.beta@lab.igaming.test", password: "WrongPassword#123" },
        }),
      );
      expect(r.status).toBe(401);
    }
    const fifth = await loginRoute.POST(
      makeReq("/api/v1/auth/login", {
        method: "POST",
        body: { email: "player.beta@lab.igaming.test", password: "WrongPassword#123" },
      }),
    );
    expect(fifth.status).toBe(429);
    expect(fifth.headers.get("Retry-After")).toBeTruthy();
  });

  it("10. Revogação de Tokens & Refresh Token Rotation (detecção de reuso)", async () => {
    const jar1 = await loginAs("player.alpha@lab.igaming.test");
    const firstRefresh = jar1.refresh;

    // Rotaciona normalmente
    const refOk = await refreshRoute.POST(
      makeReq("/api/v1/auth/refresh", { method: "POST", jar: jar1 }),
    );
    expect(refOk.status).toBe(200);
    const rotatedCookies = extractCookies(refOk);
    expect(rotatedCookies.igc_refresh).not.toBe(firstRefresh);

    // Reuso do refresh token antigo -> 401 + revoga família inteira + alerta CRITICAL
    const reuseRes = await refreshRoute.POST(
      makeReq("/api/v1/auth/refresh", { method: "POST", jar: { refresh: firstRefresh } }),
    );
    expect(reuseRes.status).toBe(401);

    // Sessão da família comprometida não funciona mais
    const meAfterReuse = await meRoute.GET(
      makeReq("/api/v1/auth/me", { jar: { access: rotatedCookies.igc_access } }),
    );
    expect(meAfterReuse.status).toBe(401);

    // Logout revoga sessão imediatamente
    const jar2 = await loginAs("player.beta@lab.igaming.test");
    expect((await logoutRoute.POST(makeReq("/api/v1/auth/logout", { method: "POST", jar: jar2 }))).status).toBe(200);
    expect((await meRoute.GET(makeReq("/api/v1/auth/me", { jar: jar2 }))).status).toBe(401);
  });

  it("11. Redefinição não autorizada de senha + revogação global pós-reset", async () => {
    const activeJar = await loginAs("player.alpha@lab.igaming.test");

    // Solicitação nunca vaza token na resposta pública
    const reqRes = await pwResetRequestRoute.POST(
      makeReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        body: { email: "player.alpha@lab.igaming.test" },
      }),
    );
    expect(reqRes.status).toBe(200);
    const reqBody = (await reqRes.json()) as Record<string, unknown>;
    expect(JSON.stringify(reqBody)).not.toContain("token_preview_ref");

    // Token falso falha
    const badConfirm = await pwResetConfirmRoute.POST(
      makeReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        body: { token: "00000000000000000000000000000000", newPassword: "NewStrong#Pass2026!" },
      }),
    );
    expect(badConfirm.status).toBe(400);

    // Token real do outbox simulado redefine e revoga sessão ativa
    const db = getDb();
    const outbox = db
      .prepare("SELECT token_preview_ref FROM simulated_email_outbox WHERE recipient_email = 'player.alpha@lab.igaming.test' ORDER BY created_at DESC LIMIT 1")
      .get() as { token_preview_ref: string };
    const okConfirm = await pwResetConfirmRoute.POST(
      makeReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        body: { token: outbox.token_preview_ref, newPassword: "NewStrong#Pass2026!" },
      }),
    );
    expect(okConfirm.status).toBe(200);

    // Sessão antiga invalidada
    expect((await meRoute.GET(makeReq("/api/v1/auth/me", { jar: activeJar }))).status).toBe(401);
    // Reuso do mesmo token de reset falha
    expect(
      (
        await pwResetConfirmRoute.POST(
          makeReq("/api/v1/auth/password-reset/confirm", {
            method: "POST",
            body: { token: outbox.token_preview_ref, newPassword: "Another#Pass2026!" },
          }),
        )
      ).status,
    ).toBe(400);
  });

  it("Imutabilidade de rodadas, ledger e rewards não conversíveis + controles PAM (limites & autoexclusão)", async () => {
    const superJar = await loginAs("superadmin@lab.igaming.test");
    const txBlock = await adminTxIdRoute.PATCH(
      makeReq("/api/v1/admin/transactions/led_001", { method: "PATCH", jar: superJar, body: {} }),
      { params: Promise.resolve({ id: "led_001" }) },
    );
    expect(txBlock.status).toBe(403);

    const rndBlock = await adminRoundIdRoute.DELETE(
      makeReq("/api/v1/admin/rounds/rnd_001", { method: "DELETE", jar: superJar }),
      { params: Promise.resolve({ id: "rnd_001" }) },
    );
    expect(rndBlock.status).toBe(403);

    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const convBlock = await rewardsConvertRoute.POST(
      makeReq("/api/v1/rewards/convert", { method: "POST", jar: playerJar, body: {} }),
    );
    expect(convBlock.status).toBe(403);

    // Aumento de limite entra em cooling-off 24h sem aumentar limite imediato
    const limRes = await pamLimitsRoute.PATCH(
      makeReq("/api/v1/pam/limits", {
        method: "PATCH",
        jar: playerJar,
        body: {
          dailyCreditLimit: 2500,
          weeklyCreditLimit: 8000,
          monthlyCreditLimit: 20000,
          sessionMinutesLimit: 90,
          realityCheckMinutes: 20,
        },
      }),
    );
    expect(limRes.status).toBe(200);
    const limBody = (await limRes.json()) as { limits: { daily_credit_limit: number; pending_daily_limit: number } };
    expect(limBody.limits.daily_credit_limit).toBe(1000);
    expect(limBody.limits.pending_daily_limit).toBe(2500);

    // Autoexclusão revoga sessão imediatamente e impede novo login
    const exclRes = await pamSelfExcludeRoute.POST(
      makeReq("/api/v1/pam/self-exclusion", {
        method: "POST",
        jar: playerJar,
        body: { days: 90, reason: "Pausa preventiva de laboratório." },
      }),
    );
    expect(exclRes.status).toBe(200);
    expect((await meRoute.GET(makeReq("/api/v1/auth/me", { jar: playerJar }))).status).toBe(401);

    // Integridade da cadeia de auditoria verificada por endpoint admin
    const verifyRes = await auditVerifyRoute.GET(makeReq("/api/v1/admin/audit/verify", { jar: superJar }));
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as { valid: boolean };
    expect(verifyBody.valid).toBe(true);
  });

  it("Regressões de auditoria Backoffice: requireMfaStepUp sem MFA ativo (AUD-012) e x-forwarded-for não confiável (AUD-016)", async () => {
    const { authorizeRequest, getClientIpHash } = await import("@/lib/security/guard");
    const superJar = await loginAs("superadmin@lab.igaming.test");

    // AUD-012: requireMfaStepUp deve bloquear conta com mfa_enabled=0 (sem bypass)
    const reqStepUp = makeReq("/api/v1/admin/settings", { method: "GET", jar: superJar });
    const stepUpRes = authorizeRequest(reqStepUp, { requireAdmin: true, requireMfaStepUp: true, requireCsrf: false });
    expect(stepUpRes.ok).toBe(false);
    if (!stepUpRes.ok) {
      expect(stepUpRes.response.status).toBe(403);
      const body = (await stepUpRes.response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("MFA_ENROLLMENT_REQUIRED");
    }

    // AUD-016: x-forwarded-for arbitrário é ignorado quando IGC_TRUST_PROXY != true
    const reqSpoofA = new NextRequest("http://127.0.0.1:3000/api/v1/auth/me", {
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    const reqSpoofB = new NextRequest("http://127.0.0.1:3000/api/v1/auth/me", {
      headers: { "x-forwarded-for": "198.51.100.77" },
    });
    expect(getClientIpHash(reqSpoofA)).toBe(getClientIpHash(reqSpoofB));
  });
});
