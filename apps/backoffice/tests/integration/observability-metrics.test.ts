import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import { resetAnalyticsDbForTests } from "@/lib/analytics/store";
import * as metricsRoute from "@/app/api/v1/admin/observability/metrics/route";
import {
  collectObservabilitySnapshot,
  recordHttpMetric,
  redactLogPayload,
  resetObsForTests,
} from "@/lib/observability/metrics";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("Observabilidade — Métricas Prometheus, Correlation IDs, Alertas Locais e Redação", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-obs-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    process.env.IGC_ALLOW_SYNTHETIC_SEED = "true";
    resetDbForTests(dbFile);
    resetAnalyticsDbForTests();
    resetObsForTests();
  });

  afterEach(() => {
    delete process.env.IGC_ALLOW_SYNTHETIC_SEED;
    resetObsForTests();
    resetAnalyticsDbForTests();
    resetDbForTests();
    const dir = path.dirname(dbFile);
    for (const f of ["", "-wal", "-shm"]) fs.rmSync(dbFile + f, { force: true });
    for (const f of ["", "-wal", "-shm"]) fs.rmSync(path.join(dir, `analytics.db${f}`), { force: true });
  });

  it("exige autenticação e permissão analytics.read, expõe JSON/Prometheus com correlation-id e redaciona segredos", async () => {
    const anon = await metricsRoute.GET(makeScopedReq("/api/v1/admin/observability/metrics", { scope: "ADMIN" }));
    expect(anon.status).toBe(401);
    expect(anon.headers.get("x-correlation-id")).toMatch(/^corr_/);

    const player = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const playerRes = await metricsRoute.GET(
      makeScopedReq("/api/v1/admin/observability/metrics", { jar: player }),
    );
    expect([401, 403]).toContain(playerRes.status);

    const support = await loginScoped("support@lab.igaming.test", { scope: "ADMIN" });
    const noPerm = await metricsRoute.GET(
      makeScopedReq("/api/v1/admin/observability/metrics", { jar: support, scope: "ADMIN" }),
    );
    expect(noPerm.status).toBe(403);

    const admin = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });
    recordHttpMetric("/api/v1/health", 200, 14);
    recordHttpMetric("/api/v1/health", 500, 1200);

    const okJson = await metricsRoute.GET(
      makeScopedReq("/api/v1/admin/observability/metrics", {
        jar: admin,
        scope: "ADMIN",
        headers: { "x-request-id": "req-corr-test-123456" },
      }),
    );
    expect(okJson.status).toBe(200);
    expect(okJson.headers.get("x-correlation-id")).toBe("req-corr-test-123456");
    const body = await okJson.json();
    expect(body.process.rssMb).toBeGreaterThan(0);
    expect(body.services).toHaveLength(7);
    expect(body.http.p95Ms).toBeGreaterThanOrEqual(14);

    const okProm = await metricsRoute.GET(
      makeScopedReq("/api/v1/admin/observability/metrics?format=prometheus", { jar: admin, scope: "ADMIN" }),
    );
    expect(okProm.status).toBe(200);
    const promText = await okProm.text();
    expect(promText).toContain("corezero_process_resident_memory_bytes");
    expect(promText).toContain("corezero_service_up");

    const redacted = redactLogPayload({
      route: "/login",
      password: "Password123!",
      mfaSecret: "JBSWY3DPEHPK3PXP",
      nested: { cookie: "cz_admin_access=abc", email: "user@test.local", token: "jwt", message: "oi" },
      ok: true,
    }) as Record<string, unknown>;
    expect(JSON.stringify(redacted)).not.toContain("Password123!");
    expect(JSON.stringify(redacted)).not.toContain("JBSWY3DPEHPK3PXP");
    expect(JSON.stringify(redacted)).not.toContain("user@test.local");
    expect(redacted.route).toBe("/login");

    const downSnap = await collectObservabilitySnapshot([
      { service: "postgresql", label: "PostgreSQL", status: "UNAVAILABLE", latencyMs: null, detail: "down" },
    ]);
    expect(downSnap.alerts.some((a) => a.code === "SERVICE_UNAVAILABLE")).toBe(true);
  });
});
