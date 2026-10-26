import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { generateTotpCode } from "@/lib/security/totp";
import * as approveRoute from "@/app/api/v1/admin/approvals/[id]/approve/route";
import * as rejectRoute from "@/app/api/v1/admin/approvals/[id]/reject/route";
import * as dashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as permissionsRoute from "@/app/api/v1/admin/permissions/route";
import * as adminSessionIdRoute from "@/app/api/v1/admin/sessions/[id]/route";
import * as settingsRoute from "@/app/api/v1/admin/settings/route";
import * as adminUserIdRoute from "@/app/api/v1/admin/users/[id]/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as mfaVerifyRoute from "@/app/api/v1/auth/mfa/verify/route";
import * as pamMfaEnableRoute from "@/app/api/v1/pam/mfa/enable/route";
import * as pamMfaSetupRoute from "@/app/api/v1/pam/mfa/setup/route";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

interface SessionJar {
  access: string;
  refresh: string;
  csrf: string;
  userId: string;
}

function makeReq(urlPath: string, opts: { method?: string; body?: unknown; jar?: SessionJar } = {}): NextRequest {
  const method = opts.method || "GET";
  const headers = new Headers({ host: "127.0.0.1:3000" });
  if (opts.jar) {
    headers.set("cookie", `igc_access=${opts.jar.access}; igc_refresh=${opts.jar.refresh}; igc_csrf=${opts.jar.csrf}`);
    if (method !== "GET") headers.set("x-csrf-token", opts.jar.csrf);
  }
  if (opts.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://127.0.0.1:3000${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

function parseJar(res: Response, body: { user: { id: string }; csrfToken: string }): SessionJar {
  const cookies: Record<string, string> = {};
  for (const raw of res.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return { access: cookies.igc_access, refresh: cookies.igc_refresh, csrf: cookies.igc_csrf || body.csrfToken, userId: body.user.id };
}

async function loginAs(email: string): Promise<SessionJar> {
  const res = await loginRoute.POST(
    makeReq("/api/v1/auth/login", { method: "POST", body: { email, password: LAB_DEFAULT_PASSWORD } }),
  );
  expect(res.status).toBe(200);
  return parseJar(res, (await res.json()) as { user: { id: string }; csrfToken: string });
}

describe("MFA Fail-Closed & Mandatory Step-Up Admin Hardening", () => {
  let dbFile = "";
  const savedEnforce = process.env.IGC_ENFORCE_ADMIN_MFA;

  beforeEach(() => {
    delete process.env.IGC_ENFORCE_ADMIN_MFA;
    dbFile = path.join("/tmp", `igc-mfa-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    process.env.IGC_ENFORCE_ADMIN_MFA = savedEnforce;
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("exige MFA step-up nas 6 rotas críticas mesmo quando admin_require_mfa='false'", async () => {
    const superJar = await loginAs("superadmin@lab.igaming.test");

    const checks = await Promise.all([
      approveRoute.POST(
        makeReq("/api/v1/admin/approvals/apr_seed_001/approve", { method: "POST", jar: superJar, body: { note: "ok ok" } }),
        { params: Promise.resolve({ id: "apr_seed_001" }) },
      ),
      rejectRoute.POST(
        makeReq("/api/v1/admin/approvals/apr_seed_001/reject", { method: "POST", jar: superJar, body: { note: "motivo" } }),
        { params: Promise.resolve({ id: "apr_seed_001" }) },
      ),
      permissionsRoute.PATCH(
        makeReq("/api/v1/admin/permissions", {
          method: "PATCH",
          jar: superJar,
          body: { role: "SUPPORT", permission: "admin:users:read", grant: true, justification: "Teste MFA obrigatório." },
        }),
      ),
      settingsRoute.PATCH(
        makeReq("/api/v1/admin/settings", {
          method: "PATCH",
          jar: superJar,
          body: { key: "lab_banner_enabled", value: "true", justification: "Teste MFA obrigatório em settings." },
        }),
      ),
      adminUserIdRoute.PATCH(
        makeReq("/api/v1/admin/users/usr_player_alpha", {
          method: "PATCH",
          jar: superJar,
          body: { actionType: "USER_STATUS_CHANGE", status: "SUSPENDED", justification: "Teste MFA obrigatório." },
        }),
        { params: Promise.resolve({ id: "usr_player_alpha" }) },
      ),
      adminSessionIdRoute.DELETE(
        makeReq("/api/v1/admin/sessions/ses_fake", { method: "DELETE", jar: superJar, body: { reason: "Teste MFA" } }),
        { params: Promise.resolve({ id: "ses_fake" }) },
      ),
    ]);

    for (const res of checks) {
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("MFA_ENROLLMENT_REQUIRED");
    }

    // Após habilitar TOTP, login seguinte em sessão sem MFA verificado recebe MFA_STEP_UP_REQUIRED ao forçar
    const setupRes = await pamMfaSetupRoute.POST(makeReq("/api/v1/pam/mfa/setup", { method: "POST", jar: superJar }));
    const { secret } = (await setupRes.json()) as { secret: string };
    await pamMfaEnableRoute.POST(
      makeReq("/api/v1/pam/mfa/enable", { method: "POST", jar: superJar, body: { code: generateTotpCode(secret) } }),
    );

    const stepUpRes = await permissionsRoute.PATCH(
      makeReq("/api/v1/admin/permissions", {
        method: "PATCH",
        jar: superJar,
        body: { role: "SUPPORT", permission: "admin:audit:read", grant: true, justification: "Com TOTP ativo validado." },
      }),
    );
    expect(stepUpRes.status).toBe(202);
  });

  it("falha fechado (fail-closed) quando admin_require_mfa está corrompida ou ausente e quando IGC_ENFORCE_ADMIN_MFA=true", async () => {
    const db = getDb();
    const admin1 = await loginAs("admin.one@lab.igaming.test");

    db.prepare("UPDATE env_settings SET value = 'invalid_bool' WHERE key = 'admin_require_mfa'").run();
    const corruptedRes = await dashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: admin1 }));
    expect(corruptedRes.status).toBe(403);
    expect((await corruptedRes.json()).error.code).toBe("ADMIN_MFA_REQUIRED");

    const alert = db.prepare("SELECT COUNT(*) as c FROM security_alerts WHERE alert_type = 'CORRUPTED_SECURITY_SETTING'").get() as {
      c: number;
    };
    expect(alert.c).toBeGreaterThanOrEqual(1);

    db.prepare("DELETE FROM env_settings WHERE key = 'admin_require_mfa'").run();
    expect((await dashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: admin1 }))).status).toBe(403);

    // IGC_ENFORCE_ADMIN_MFA=true bloqueia até solicitação de admin_require_mfa='false' mesmo autenticado com MFA
    db.prepare("INSERT INTO env_settings (key, value, description, updated_at) VALUES ('admin_require_mfa', 'true', 'test', ?)").run(
      new Date().toISOString(),
    );
    process.env.IGC_ENFORCE_ADMIN_MFA = "true";
    const superJar = await loginAs("superadmin@lab.igaming.test");
    const setupRes = await pamMfaSetupRoute.POST(makeReq("/api/v1/pam/mfa/setup", { method: "POST", jar: superJar }));
    const { secret } = (await setupRes.json()) as { secret: string };
    await pamMfaEnableRoute.POST(
      makeReq("/api/v1/pam/mfa/enable", { method: "POST", jar: superJar, body: { code: generateTotpCode(secret) } }),
    );
    const login2 = await loginRoute.POST(
      makeReq("/api/v1/auth/login", { method: "POST", body: { email: "superadmin@lab.igaming.test", password: LAB_DEFAULT_PASSWORD } }),
    );
    const { mfaChallengeToken } = (await login2.json()) as { mfaChallengeToken: string };
    const mfaLoginRes = await mfaVerifyRoute.POST(
      makeReq("/api/v1/auth/mfa/verify", {
        method: "POST",
        body: { mfaChallengeToken, totpCode: generateTotpCode(secret, Date.now(), 1) },
      }),
    );
    expect(mfaLoginRes.status).toBe(200);
    const superMfaJar = parseJar(mfaLoginRes, (await mfaLoginRes.json()) as { user: { id: string }; csrfToken: string });

    const disableAttempt = await settingsRoute.PATCH(
      makeReq("/api/v1/admin/settings", {
        method: "PATCH",
        jar: superMfaJar,
        body: { key: "admin_require_mfa", value: "false", justification: "Tentando desativar política global." },
      }),
    );
    expect(disableAttempt.status).toBe(403);
    expect((await disableAttempt.json()).error.code).toBe("SECURITY_POLICY_IMMUTABLE");
  });
});
