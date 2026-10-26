import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import * as approvalsRoute from "@/app/api/v1/admin/approvals/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import {
  listAuditLogsAdmin,
  listRoundsAdmin,
  listSecurityAlertsAdmin,
  listSessionsAdmin,
  listTransactionsAdmin,
  listUsersAdmin,
  listWalletsAdmin,
} from "@/lib/services/admin-service";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("SQL Hardening Regressions (15 Ocorrências Eliminadas sem Interpolação)", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-sql-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("neutralizes SQLi payloads in listUsersAdmin sortBy/sortDir and filter bindings", () => {
    const sqli = "' OR 1=1 --";
    const malicious = listUsersAdmin({
      search: sqli,
      role: sqli,
      status: sqli,
      sortBy: "created_at; DROP TABLE users;--",
      sortDir: "DESC; SELECT * FROM audit_logs",
    });
    expect(malicious.items).toHaveLength(0);
    expect(malicious.total).toBe(0);

    const byRiskAsc = listUsersAdmin({ role: "PLAYER", sortBy: "risk_score", sortDir: "ASC" });
    expect(byRiskAsc.total).toBeGreaterThanOrEqual(2);
    const tableStillExists = getDb().prepare("SELECT COUNT(*) as c FROM users").get() as { c: number };
    expect(tableStillExists.c).toBeGreaterThanOrEqual(10);
  });

  it("neutralizes SQLi and preserves exact filtering across wallets, transactions, rounds, sessions, alerts and audit", () => {
    const sqli = "x' UNION SELECT 1,2,3--";

    expect(listWalletsAdmin(1, 20, sqli).items).toHaveLength(0);
    expect(listWalletsAdmin(1, 20, "player.alpha").total).toBe(1);

    expect(listTransactionsAdmin(1, 20, sqli).items).toHaveLength(0);
    expect(listTransactionsAdmin(1, 20, "").total).toBeGreaterThanOrEqual(1);

    expect(listRoundsAdmin(1, 20, sqli).items).toHaveLength(0);
    expect(listRoundsAdmin(1, 20, "").total).toBeGreaterThanOrEqual(1);

    const activeSessions = listSessionsAdmin(1, 25, true);
    const allSessions = listSessionsAdmin(1, 25, false);
    expect(allSessions.total).toBeGreaterThanOrEqual(activeSessions.total);

    expect(listSecurityAlertsAdmin(1, 25, sqli).items).toHaveLength(0);
    expect(listSecurityAlertsAdmin(1, 25, "").total).toBeGreaterThanOrEqual(1);

    expect(listAuditLogsAdmin(1, 30, sqli, sqli).items).toHaveLength(0);
    expect(listAuditLogsAdmin(1, 30, "SUCCESS", "").total).toBeGreaterThanOrEqual(1);
  });

  it("neutralizes SQLi filter on GET /api/v1/admin/approvals", async () => {
    const loginRes = await loginRoute.POST(
      new NextRequest("http://127.0.0.1:3000/api/v1/auth/login", {
        method: "POST",
        headers: { host: "127.0.0.1:3000", "content-type": "application/json" },
        body: JSON.stringify({ email: "admin.one@lab.igaming.test", password: LAB_DEFAULT_PASSWORD }),
      }),
    );
    const cookies: Record<string, string> = {};
    for (const raw of loginRes.headers.getSetCookie()) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
    const cookieHeader = `igc_access=${cookies.igc_access}; igc_refresh=${cookies.igc_refresh}; igc_csrf=${cookies.igc_csrf}`;

    const badRes = await approvalsRoute.GET(
      new NextRequest("http://127.0.0.1:3000/api/v1/admin/approvals?status=' OR 1=1--", {
        headers: { host: "127.0.0.1:3000", cookie: cookieHeader },
      }),
    );
    expect(badRes.status).toBe(200);
    expect((await badRes.json()).items).toHaveLength(0);

    const pendingRes = await approvalsRoute.GET(
      new NextRequest("http://127.0.0.1:3000/api/v1/admin/approvals?status=PENDING", {
        headers: { host: "127.0.0.1:3000", cookie: cookieHeader },
      }),
    );
    expect(pendingRes.status).toBe(200);
    expect((await pendingRes.json()).items.length).toBeGreaterThanOrEqual(1);
  });
});
