import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import * as approveRoute from "@/app/api/v1/admin/approvals/[id]/approve/route";
import * as rejectRoute from "@/app/api/v1/admin/approvals/[id]/reject/route";
import * as adminAuditRoute from "@/app/api/v1/admin/audit/route";
import * as adminPermissionsRoute from "@/app/api/v1/admin/permissions/route";
import * as adminRewardsActivateRoute from "@/app/api/v1/admin/rewards/campaigns/[id]/activate/route";
import * as adminRewardsGrantsRoute from "@/app/api/v1/admin/rewards/grants/route";
import * as adminSettingsRoute from "@/app/api/v1/admin/settings/route";
import * as adminTransactionsRoute from "@/app/api/v1/admin/transactions/route";
import * as adminUserIdRoute from "@/app/api/v1/admin/users/[id]/route";
import * as adminWalletsRoute from "@/app/api/v1/admin/wallets/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as refreshRoute from "@/app/api/v1/auth/refresh/route";
import * as pamMfaEnableRoute from "@/app/api/v1/pam/mfa/enable/route";
import * as pamMfaSetupRoute from "@/app/api/v1/pam/mfa/setup/route";
import * as pamPasswordRoute from "@/app/api/v1/pam/password/route";
import { generateTotpCode } from "@/lib/security/totp";
import * as pamSelfExcludeRoute from "@/app/api/v1/pam/self-exclusion/route";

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
    if (eq > 0) out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return out;
}

function makeReq(
  urlPath: string,
  opts: { method?: string; body?: unknown; jar?: Partial<SessionJar>; headers?: Record<string, string> } = {},
): NextRequest {
  const method = opts.method || "GET";
  const headers = new Headers(opts.headers);
  if (!headers.has("host")) headers.set("host", "localhost:3100");
  const cookieParts: string[] = [];
  if (opts.jar?.access) cookieParts.push(`igc_access=${opts.jar.access}`);
  if (opts.jar?.refresh) cookieParts.push(`igc_refresh=${opts.jar.refresh}`);
  if (opts.jar?.csrf) cookieParts.push(`igc_csrf=${opts.jar.csrf}`);
  if (cookieParts.length) headers.set("cookie", cookieParts.join("; "));
  if (method !== "GET" && method !== "HEAD" && opts.jar?.csrf && !headers.has("x-csrf-token")) {
    headers.set("x-csrf-token", opts.jar.csrf);
  }
  if (opts.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://localhost:3100${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function loginAs(email: string, password = LAB_DEFAULT_PASSWORD): Promise<SessionJar> {
  const res = await loginRoute.POST(makeReq("/api/v1/auth/login", { method: "POST", body: { email, password } }));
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

describe("Regressões de Auditoria — Autorização, Rewards, Governança e Paginação", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-audit-authz-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("AUD-001: impede ADMINs de rebaixar SUPER_ADMIN, bloqueia payload parcial e conta CLOSED", async () => {
    const admin1 = await loginAs("admin.one@lab.igaming.test");
    const admin2 = await loginAs("admin.two@lab.igaming.test");
    await enrollMfaForJar(admin1);
    await enrollMfaForJar(admin2);

    const roleDownAttempt = await adminUserIdRoute.PATCH(
      makeReq("/api/v1/admin/users/usr_superadmin_01", {
        method: "PATCH",
        jar: admin1,
        body: { actionType: "USER_ROLE_CHANGE", role: "PLAYER", justification: "Tentando rebaixar SUPER_ADMIN." },
      }),
      { params: Promise.resolve({ id: "usr_superadmin_01" }) },
    );
    expect(roleDownAttempt.status).toBe(403);

    const missingStatus = await adminUserIdRoute.PATCH(
      makeReq("/api/v1/admin/users/usr_player_beta", {
        method: "PATCH",
        jar: admin1,
        body: { actionType: "USER_STATUS_CHANGE", justification: "Sem campo status no payload." },
      }),
      { params: Promise.resolve({ id: "usr_player_beta" }) },
    );
    expect(missingStatus.status).toBe(400);

    const db = getDb();
    db.prepare("UPDATE users SET status = 'CLOSED' WHERE id = 'usr_player_beta'").run();
    const reactivateClosed = await adminUserIdRoute.PATCH(
      makeReq("/api/v1/admin/users/usr_player_beta", {
        method: "PATCH",
        jar: admin1,
        body: { actionType: "USER_STATUS_CHANGE", status: "ACTIVE", justification: "Tentando reativar conta encerrada." },
      }),
      { params: Promise.resolve({ id: "usr_player_beta" }) },
    );
    expect(reactivateClosed.status).toBe(409);

    const supportJar = await loginAs("support@lab.igaming.test");
    const promReq = await adminUserIdRoute.PATCH(
      makeReq("/api/v1/admin/users/usr_support_01", {
        method: "PATCH",
        jar: admin1,
        body: { actionType: "USER_ROLE_CHANGE", role: "SECURITY_ANALYST", justification: "Mudança legítima de função." },
      }),
      { params: Promise.resolve({ id: "usr_support_01" }) },
    );
    expect(promReq.status).toBe(202);
    const { approval } = (await promReq.json()) as { approval: { id: string } };
    const apprRes = await approveRoute.POST(
      makeReq(`/api/v1/admin/approvals/${approval.id}/approve`, {
        method: "POST",
        jar: admin2,
        body: { note: "Aprovado pelo segundo admin" },
      }),
      { params: Promise.resolve({ id: approval.id }) },
    );
    expect(apprRes.status).toBe(200);
    const refAfter = await refreshRoute.POST(makeReq("/api/v1/auth/refresh", { method: "POST", jar: supportJar }));
    expect(refAfter.status).toBe(401);
  });

  it("AUD-006: rejeição limpa reward_grant/campanha pendente e aprovação revalida risco/autoexclusão", async () => {
    const admin1 = await loginAs("admin.one@lab.igaming.test");
    const admin2 = await loginAs("admin.two@lab.igaming.test");
    await enrollMfaForJar(admin1);
    await enrollMfaForJar(admin2);

    const act1 = await adminRewardsActivateRoute.POST(
      makeReq("/api/v1/admin/rewards/campaigns/cmp_responsible_2026/activate", {
        method: "POST",
        jar: admin1,
        body: { justification: "Ativando campanha para teste de rejeição." },
      }),
      { params: Promise.resolve({ id: "cmp_responsible_2026" }) },
    );
    expect(act1.status).toBe(202);
    const act1AprId = ((await act1.json()) as { approval: { id: string } }).approval.id;

    const dupAct = await adminRewardsActivateRoute.POST(
      makeReq("/api/v1/admin/rewards/campaigns/cmp_responsible_2026/activate", {
        method: "POST",
        jar: admin1,
        body: { justification: "Tentando ativar campanha já pendente." },
      }),
      { params: Promise.resolve({ id: "cmp_responsible_2026" }) },
    );
    expect(dupAct.status).toBe(409);

    const rejCamp = await rejectRoute.POST(
      makeReq(`/api/v1/admin/approvals/${act1AprId}/reject`, {
        method: "POST",
        jar: admin2,
        body: { note: "Rejeitada em revisão." },
      }),
      { params: Promise.resolve({ id: act1AprId }) },
    );
    expect(rejCamp.status).toBe(200);
    const db = getDb();
    expect(
      (db.prepare("SELECT status FROM reward_campaigns WHERE id = 'cmp_responsible_2026'").get() as { status: string })
        .status,
    ).toBe("INACTIVE");

    const act2 = await adminRewardsActivateRoute.POST(
      makeReq("/api/v1/admin/rewards/campaigns/cmp_responsible_2026/activate", {
        method: "POST",
        jar: admin1,
        body: { justification: "Nova solicitação de ativação após ajustes." },
      }),
      { params: Promise.resolve({ id: "cmp_responsible_2026" }) },
    );
    const act2AprId = ((await act2.json()) as { approval: { id: string } }).approval.id;
    await approveRoute.POST(
      makeReq(`/api/v1/admin/approvals/${act2AprId}/approve`, {
        method: "POST",
        jar: admin2,
        body: { note: "Aprovada" },
      }),
      { params: Promise.resolve({ id: act2AprId }) },
    );

    const gr1 = await adminRewardsGrantsRoute.POST(
      makeReq("/api/v1/admin/rewards/grants", {
        method: "POST",
        jar: admin1,
        body: {
          userId: "usr_player_alpha",
          campaignId: "cmp_responsible_2026",
          grantPeriodKey: "2026-12",
          idempotencyKey: "idem-rej-test-1",
          justification: "Concessão experimental para teste de rejeição.",
        },
      }),
    );
    expect(gr1.status).toBe(202);
    const gr1Body = (await gr1.json()) as { grantId: string; approval: { id: string } };
    await rejectRoute.POST(
      makeReq(`/api/v1/admin/approvals/${gr1Body.approval.id}/reject`, {
        method: "POST",
        jar: admin2,
        body: { note: "Rejeitando para liberar cota." },
      }),
      { params: Promise.resolve({ id: gr1Body.approval.id }) },
    );
    expect(
      (db.prepare("SELECT status FROM reward_grants WHERE id = ?").get(gr1Body.grantId) as { status: string }).status,
    ).toBe("REVOKED");

    const gr2 = await adminRewardsGrantsRoute.POST(
      makeReq("/api/v1/admin/rewards/grants", {
        method: "POST",
        jar: admin1,
        body: {
          userId: "usr_player_alpha",
          campaignId: "cmp_responsible_2026",
          grantPeriodKey: "2026-12",
          idempotencyKey: "idem-toctou-test-2",
          justification: "Concessão antes de elevação de risco.",
        },
      }),
    );
    expect(gr2.status).toBe(202);
    const gr2Body = (await gr2.json()) as { grantId: string; approval: { id: string } };

    db.prepare("UPDATE user_verifications SET risk_tier = 'HIGH', risk_score = 78 WHERE user_id = 'usr_player_alpha'").run();
    const lateApproveRisk = await approveRoute.POST(
      makeReq(`/api/v1/admin/approvals/${gr2Body.approval.id}/approve`, {
        method: "POST",
        jar: admin2,
        body: { note: "Tentando aprovar após elevação de risco" },
      }),
      { params: Promise.resolve({ id: gr2Body.approval.id }) },
    );
    expect(lateApproveRisk.status).toBe(403);

    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    await pamSelfExcludeRoute.POST(
      makeReq("/api/v1/pam/self-exclusion", {
        method: "POST",
        jar: playerJar,
        body: { days: 90, reason: "Autoexclusão antes do Checker aprovar." },
      }),
    );
    const lateApproveExcl = await approveRoute.POST(
      makeReq(`/api/v1/admin/approvals/${gr2Body.approval.id}/approve`, {
        method: "POST",
        jar: admin2,
        body: { note: "Tentando aprovar após autoexclusão" },
      }),
      { params: Promise.resolve({ id: gr2Body.approval.id }) },
    );
    expect(lateApproveExcl.status).toBe(409);

    expect(
      (
        db.prepare("SELECT points_balance FROM reward_wallets WHERE user_id = 'usr_player_alpha'").get() as {
          points_balance: number;
        }
      ).points_balance,
    ).toBe(250);
  });

  it("AUD-007 & AUD-008: valida settings/permissões, paginação segura e refresh history em troca de senha", async () => {
    const superJar = await loginAs("superadmin@lab.igaming.test");
    await enrollMfaForJar(superJar);

    expect(
      (
        await adminSettingsRoute.PATCH(
          makeReq("/api/v1/admin/settings", {
            method: "PATCH",
            jar: superJar,
            body: { key: "brute_force_max_attempts", value: "99999", justification: "Tentativa de desativar brute force." },
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await adminSettingsRoute.PATCH(
          makeReq("/api/v1/admin/settings", {
            method: "PATCH",
            jar: superJar,
            body: { key: "admin_require_mfa", value: "abc", justification: "Valor booleano inválido." },
          }),
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await adminPermissionsRoute.PATCH(
          makeReq("/api/v1/admin/permissions", {
            method: "PATCH",
            jar: superJar,
            body: { role: "PLAYER", permission: "admin:users:read", grant: true, justification: "Violando SoD de PLAYER." },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await adminPermissionsRoute.PATCH(
          makeReq("/api/v1/admin/permissions", {
            method: "PATCH",
            jar: superJar,
            body: {
              role: "SUPER_ADMIN",
              permission: "admin:permissions:write",
              grant: false,
              justification: "Tentativa de lockout em SUPER_ADMIN.",
            },
          }),
        )
      ).status,
    ).toBe(403);

    const txRes = await adminTransactionsRoute.GET(
      makeReq("/api/v1/admin/transactions?page=-5&pageSize=-1", { jar: superJar }),
    );
    expect(txRes.status).toBe(200);
    const txData = (await txRes.json()) as { page: number; pageSize: number };
    expect(txData.page).toBe(1);
    expect(txData.pageSize).toBe(1);

    const audRes = await adminAuditRoute.GET(
      makeReq("/api/v1/admin/audit?page=abc&pageSize=99999", { jar: superJar }),
    );
    expect(audRes.status).toBe(200);
    const audData = (await audRes.json()) as { page: number; pageSize: number };
    expect(audData.page).toBe(1);
    expect(audData.pageSize).toBe(50);

    const walRes = await adminWalletsRoute.GET(
      makeReq("/api/v1/admin/wallets?page=0&pageSize=0", { jar: superJar }),
    );
    expect(walRes.status).toBe(200);
    expect(((await walRes.json()) as { pageSize: number }).pageSize).toBe(1);

    const sessionA = await loginAs("player.alpha@lab.igaming.test");
    const sessionB = await loginAs("player.alpha@lab.igaming.test");
    const chRes = await pamPasswordRoute.POST(
      makeReq("/api/v1/pam/password", {
        method: "POST",
        jar: sessionB,
        body: { currentPassword: LAB_DEFAULT_PASSWORD, newPassword: "Updated#Strong2026!" },
      }),
    );
    expect(chRes.status).toBe(200);
    const refreshA = await refreshRoute.POST(makeReq("/api/v1/auth/refresh", { method: "POST", jar: sessionA }));
    expect(refreshA.status).toBe(401);
  });
});
