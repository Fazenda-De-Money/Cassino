import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import * as approveRoute from "@/app/api/v1/admin/approvals/[id]/approve/route";
import * as rejectRoute from "@/app/api/v1/admin/approvals/[id]/reject/route";
import * as dashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as permissionsRoute from "@/app/api/v1/admin/permissions/route";
import * as adminSessionIdRoute from "@/app/api/v1/admin/sessions/[id]/route";
import * as settingsRoute from "@/app/api/v1/admin/settings/route";
import * as adminUserIdRoute from "@/app/api/v1/admin/users/[id]/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const makeReq = makeScopedReq;
const loginAs = (email: string) => loginScoped(email);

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
    const db = getDb();
    db.prepare("UPDATE env_settings SET value = 'false' WHERE key = 'admin_require_mfa'").run();
    const superJar = await loginAs("superadmin@lab.igaming.test");
    db.prepare("UPDATE users SET mfa_enabled = 0 WHERE id = ?").run(superJar.userId);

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
      expect((await res.json()).error.code).toBe("ADMIN_MFA_REQUIRED");
    }

    db.prepare("UPDATE users SET mfa_enabled = 1 WHERE id = ?").run(superJar.userId);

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
    db.prepare("UPDATE users SET mfa_enabled = 0 WHERE id = ?").run(admin1.userId);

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

    db.prepare("INSERT INTO env_settings (key, value, description, updated_at) VALUES ('admin_require_mfa', 'true', 'test', ?)").run(
      new Date().toISOString(),
    );
    process.env.IGC_ENFORCE_ADMIN_MFA = "true";
    const superMfaJar = await loginAs("superadmin@lab.igaming.test");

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
