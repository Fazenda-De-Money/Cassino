import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import * as adminUsersRoute from "@/app/api/v1/admin/users/route";
import * as adminUserIdRoute from "@/app/api/v1/admin/users/[id]/route";
import * as adminUserVerifyRoute from "@/app/api/v1/admin/users/[id]/verifications/route";
import * as adminPermissionsRoute from "@/app/api/v1/admin/permissions/route";
import * as adminApproveRoute from "@/app/api/v1/admin/approvals/[id]/approve/route";
import * as adminWalletsRoute from "@/app/api/v1/admin/wallets/route";
import * as adminTransactionsRoute from "@/app/api/v1/admin/transactions/route";
import * as adminRoundsRoute from "@/app/api/v1/admin/rounds/route";
import * as adminSessionsRoute from "@/app/api/v1/admin/sessions/route";
import * as adminApprovalsRoute from "@/app/api/v1/admin/approvals/route";
import * as adminRewardsRoute from "@/app/api/v1/admin/rewards/route";
import * as authMeRoute from "@/app/api/v1/auth/me/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("Minimização Server-Side de PII & RBAC em /api/v1/admin/users (INT-MED-01)", () => {
  let dbFile = "";
  const savedEnforce = process.env.IGC_ENFORCE_ADMIN_MFA;

  beforeEach(() => {
    delete process.env.IGC_ENFORCE_ADMIN_MFA;
    dbFile = path.join("/tmp", `igc-priv-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    process.env.IGC_ENFORCE_ADMIN_MFA = savedEnforce;
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("mascara e-mail por padrão no JSON de listagem/detalhe e retorna Cache-Control: no-store", async () => {
    const superJar = await loginScoped("superadmin@lab.igaming.test");

    const listRes = await adminUsersRoute.GET(makeScopedReq("/api/v1/admin/users", { jar: superJar }));
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("cache-control")).toBe("no-store");
    const listData = (await listRes.json()) as { items: Array<{ id: string; email: string; email_masked: boolean }> };
    const alpha = listData.items.find((u) => u.id === "usr_player_alpha");
    expect(alpha?.email_masked).toBe(true);
    expect(alpha?.email).toBe("pl***@lab.igaming.test");

    const detailRes = await adminUserIdRoute.GET(
      makeScopedReq("/api/v1/admin/users/usr_player_alpha", { jar: superJar }),
      { params: Promise.resolve({ id: "usr_player_alpha" }) },
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.headers.get("cache-control")).toBe("no-store");
    const detailData = (await detailRes.json()) as { user: { email: string; email_masked: boolean } };
    expect(detailData.user.email_masked).toBe(true);
    expect(detailData.user.email).toBe("pl***@lab.igaming.test");
  });

  it("rejeita revealEmail=true para SUPPORT (403), exige MFA e audita revelação autorizada", async () => {
    const supportJar = await loginScoped("support@lab.igaming.test");
    const deniedList = await adminUsersRoute.GET(makeScopedReq("/api/v1/admin/users?revealEmail=true", { jar: supportJar }));
    expect(deniedList.status).toBe(403);
    expect(await deniedList.text()).toContain("admin:users:read_pii");

    const deniedDetail = await adminUserIdRoute.GET(
      makeScopedReq("/api/v1/admin/users/usr_player_alpha?revealEmail=true", { jar: supportJar }),
      { params: Promise.resolve({ id: "usr_player_alpha" }) },
    );
    expect(deniedDetail.status).toBe(403);

    const db = getDb();
    db.prepare("UPDATE env_settings SET value = 'false' WHERE key = 'admin_require_mfa'").run();
    const noMfaSuperJar = await loginScoped("superadmin@lab.igaming.test");
    db.prepare("UPDATE users SET mfa_enabled = 0 WHERE id = ?").run(noMfaSuperJar.userId);
    const noMfaReveal = await adminUserIdRoute.GET(
      makeScopedReq("/api/v1/admin/users/usr_player_alpha?revealEmail=true", { jar: noMfaSuperJar }),
      { params: Promise.resolve({ id: "usr_player_alpha" }) },
    );
    expect(noMfaReveal.status).toBe(403);
    expect(await noMfaReveal.text()).toMatch(/ADMIN_MFA_REQUIRED|MFA_STEP_UP_REQUIRED/);

    db.prepare("UPDATE env_settings SET value = 'true' WHERE key = 'admin_require_mfa'").run();
    db.prepare("UPDATE users SET mfa_enabled = 1 WHERE id = ?").run(noMfaSuperJar.userId);
    const mfaSuperJar = await loginScoped("superadmin@lab.igaming.test");
    const allowedDetail = await adminUserIdRoute.GET(
      makeScopedReq("/api/v1/admin/users/usr_player_alpha?revealEmail=true", { jar: mfaSuperJar }),
      { params: Promise.resolve({ id: "usr_player_alpha" }) },
    );
    expect(allowedDetail.status).toBe(200);
    const allowedJson = (await allowedDetail.json()) as { user: { email: string; email_masked: boolean } };
    expect(allowedJson.user.email_masked).toBe(false);
    expect(allowedJson.user.email).toBe("player.alpha@lab.igaming.test");

    const auditRow = db
      .prepare("SELECT action, resource_id FROM audit_logs WHERE action = 'ADMIN_USER_PII_REVEALED' AND resource_id = 'usr_player_alpha'")
      .get() as { action: string; resource_id: string } | undefined;
    expect(auditRow?.action).toBe("ADMIN_USER_PII_REVEALED");
  });

  it("bloqueia auto-revisão e revisão acima da hierarquia em verifications, e mascara PII + no-store nos demais endpoints admin", async () => {
    const complianceJar = await loginScoped("compliance@lab.igaming.test");
    const superJar = await loginScoped("superadmin@lab.igaming.test");

    const selfReview = await adminUserVerifyRoute.PATCH(
      makeScopedReq(`/api/v1/admin/users/${complianceJar.userId}/verifications`, {
        method: "PATCH",
        jar: complianceJar,
        body: {
          kycStatus: "VERIFIED_SIMULATED",
          eligibilityStatus: "ELIGIBLE",
          riskScore: 0,
          justification: "Auto-aprovação ilícita.",
        },
      }),
      { params: Promise.resolve({ id: complianceJar.userId }) },
    );
    expect(selfReview.status).toBe(403);
    expect(await selfReview.text()).toContain("SELF_REVIEW_FORBIDDEN");

    const higherRoleReview = await adminUserVerifyRoute.PATCH(
      makeScopedReq("/api/v1/admin/users/usr_superadmin_01/verifications", {
        method: "PATCH",
        jar: complianceJar,
        body: {
          kycStatus: "REJECTED_SIMULATED",
          eligibilityStatus: "SUSPENDED",
          riskScore: 99,
          justification: "Tentativa de suspensão de superior.",
        },
      }),
      { params: Promise.resolve({ id: "usr_superadmin_01" }) },
    );
    expect(higherRoleReview.status).toBe(403);
    expect(await higherRoleReview.text()).toContain("ROLE_HIERARCHY_VIOLATION");

    const walRes = await adminWalletsRoute.GET(makeScopedReq("/api/v1/admin/wallets", { jar: superJar }));
    expect(walRes.status).toBe(200);
    expect(walRes.headers.get("cache-control")).toBe("no-store");
    const walJson = (await walRes.json()) as { items: Array<{ email: string; email_masked: boolean }> };
    expect(walJson.items[0]?.email_masked).toBe(true);
    expect(walJson.items.every((item) => item.email.includes("***@"))).toBe(true);

    const txRes = await adminTransactionsRoute.GET(makeScopedReq("/api/v1/admin/transactions", { jar: superJar }));
    expect(txRes.status).toBe(200);
    expect(txRes.headers.get("cache-control")).toBe("no-store");
    const txJson = (await txRes.json()) as { items: Array<{ email: string; email_masked: boolean }> };
    expect(txJson.items.every((item) => item.email_masked && item.email.includes("***@"))).toBe(true);

    const rndRes = await adminRoundsRoute.GET(makeScopedReq("/api/v1/admin/rounds", { jar: superJar }));
    expect(rndRes.status).toBe(200);
    expect(rndRes.headers.get("cache-control")).toBe("no-store");
    const rndJson = (await rndRes.json()) as { items: Array<{ email: string; email_masked: boolean }> };
    expect(rndJson.items.every((item) => item.email_masked && item.email.includes("***@"))).toBe(true);

    const sesRes = await adminSessionsRoute.GET(makeScopedReq("/api/v1/admin/sessions", { jar: superJar }));
    expect(sesRes.status).toBe(200);
    expect(sesRes.headers.get("cache-control")).toBe("no-store");
    const sesJson = (await sesRes.json()) as { items: Array<{ email: string; email_masked: boolean }> };
    expect(sesJson.items.every((item) => item.email_masked && item.email.includes("***@"))).toBe(true);

    const meRes = await authMeRoute.GET(makeScopedReq("/api/v1/auth/me", { jar: superJar }));
    expect(meRes.status).toBe(200);
    expect(meRes.headers.get("cache-control")).toBe("no-store");

    const supportJar = await loginScoped("support@lab.igaming.test");
    const rewardsRes = await adminRewardsRoute.GET(makeScopedReq("/api/v1/admin/rewards", { jar: supportJar }));
    expect(rewardsRes.status).toBe(200);
    expect(rewardsRes.headers.get("cache-control")).toBe("no-store");
    const rewardsJson = (await rewardsRes.json()) as { grants: Array<{ email: string; email_masked: boolean }> };
    expect(rewardsJson.grants.length).toBeGreaterThan(0);
    expect(rewardsJson.grants.every((g) => g.email_masked && g.email.includes("***@"))).toBe(true);
    expect(JSON.stringify(rewardsJson.grants)).not.toContain("player.alpha@lab.igaming.test");
  });

  it("impede escalação de permissões privilegiadas e autoaprovação entre pares ADMIN em ROLE_PERMISSION_UPDATE", async () => {
    const superJar = await loginScoped("superadmin@lab.igaming.test");
    const adminOneJar = await loginScoped("admin.one@lab.igaming.test");
    const adminTwoJar = await loginScoped("admin.two@lab.igaming.test");

    const privGrantRes = await adminPermissionsRoute.PATCH(
      makeScopedReq("/api/v1/admin/permissions", {
        method: "PATCH",
        jar: superJar,
        body: {
          role: "ADMIN",
          permission: "admin:permissions:write",
          grant: true,
          justification: "Tentativa de delegar controle RBAC para ADMIN.",
        },
      }),
    );
    expect(privGrantRes.status).toBe(403);
    expect(await privGrantRes.text()).toContain("PRIVILEGED_PERMISSION_FORBIDDEN");

    // Cria solicitação válida direcionada a ADMIN (ex.: admin:audit:read), e garante que outro ADMIN não aprova ADMIN
    const reqRes = await adminPermissionsRoute.PATCH(
      makeScopedReq("/api/v1/admin/permissions", {
        method: "PATCH",
        jar: superJar,
        body: {
          role: "ADMIN",
          permission: "admin:audit:read",
          grant: true,
          justification: "Solicitação para testar teto de checker ADMIN.",
        },
      }),
    );
    expect(reqRes.status).toBe(202);
    const reqData = (await reqRes.json()) as { approval: { id: string } };

    const apprList = await adminApprovalsRoute.GET(makeScopedReq("/api/v1/admin/approvals", { jar: adminOneJar }));
    expect(apprList.status).toBe(200);
    expect(apprList.headers.get("cache-control")).toBe("no-store");
    const apprJson = (await apprList.json()) as { items: Array<{ maker_email: string; email_masked: boolean }> };
    expect(apprJson.items.every((item) => item.email_masked && item.maker_email.includes("***@"))).toBe(true);

    const peerApprove = await adminApproveRoute.POST(
      makeScopedReq(`/api/v1/admin/approvals/${reqData.approval.id}/approve`, {
        method: "POST",
        jar: adminTwoJar,
        body: { note: "Tentativa de aprovação entre pares ADMIN." },
      }),
      { params: Promise.resolve({ id: reqData.approval.id }) },
    );
    expect(peerApprove.status).toBe(403);
    expect(await peerApprove.text()).toContain("ROLE_HIERARCHY_VIOLATION");
  });
});
