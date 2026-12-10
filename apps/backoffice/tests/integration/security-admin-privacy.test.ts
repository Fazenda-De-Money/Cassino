import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import * as adminUsersRoute from "@/app/api/v1/admin/users/route";
import * as adminUserIdRoute from "@/app/api/v1/admin/users/[id]/route";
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
});
