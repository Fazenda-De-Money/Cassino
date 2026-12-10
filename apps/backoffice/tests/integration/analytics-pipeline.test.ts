import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { normalizeEndpoint, normalizeRoute } from "@/lib/analytics/events";
import { parseRange, summary, toCsv } from "@/lib/analytics/query";
import { aggregateDay, getAnalyticsDb, ingestEvents, localDayHour, purgeExpired, resetAnalyticsDbForTests } from "@/lib/analytics/store";
import { recordSamples } from "@/lib/analytics/monitor";
import * as ingestRoute from "@/app/api/v1/internal/analytics/events/route";
import * as summaryRoute from "@/app/api/v1/admin/analytics/summary/route";
import * as reportsRoute from "@/app/api/v1/admin/reports/route";
import * as exportRoute from "@/app/api/v1/admin/reports/export/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const ev = (type: string, sessionId: string, extra: Record<string, unknown> = {}) => ({ eventId: crypto.randomUUID(), sessionId, type, route: "/catalog?cat=slots", device: "mobile", ...extra });
const sessions = (n: number) => Array.from({ length: n }, () => crypto.randomUUID());

describe("Analytics agregado — coleta validada, dedup, agregação, k-anonimato, retenção, relatórios e exportação", () => {
  let dir = "";
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "igc-an-"));
    process.env.IGC_ANALYTICS_DB_PATH = path.join(dir, "analytics.db");
    resetDbForTests(path.join(dir, "pam.db"));
    resetAnalyticsDbForTests();
    getDb();
  });
  afterEach(() => {
    resetAnalyticsDbForTests();
    resetDbForTests();
    delete process.env.IGC_ANALYTICS_DB_PATH;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("normaliza rotas/endpoints e recusa propriedades arbitrárias ou sensíveis sem gravar o conteúdo", () => {
    expect(normalizeRoute("/catalog?cat=slots#x")).toBe("/catalog");
    expect(normalizeRoute("/account/security")).toBe("/account/*");
    expect(normalizeRoute("/users/123/email@x.com")).toBe("/other");
    expect(normalizeEndpoint("/api/wallet/usr_123?token=abc")).toBe("/api/wallet");
    const db = getAnalyticsDb();
    const s = crypto.randomUUID();
    const r = ingestEvents(db, [
      ev("page_view", s),
      ev("page_view", s, { password: "segredo" }),
      ev("page_view", s, { email: "a@b.c" }),
      ev("demo_open", s, { demoRoute: "/demos/crash" }),
      ev("hack", s),
      "texto",
      ev("performance_sample", s, { metric: "LCP", value: -1 }),
    ]);
    expect(r).toEqual({ accepted: 1, duplicates: 0, rejected: 6 });
    const raw = JSON.stringify(db.prepare("SELECT * FROM analytics_events").all()) + JSON.stringify(db.prepare("SELECT * FROM analytics_ingest_rejections").all());
    expect(raw).not.toMatch(/segredo|a@b\.c|crash|\?cat=/);
    expect(raw).not.toContain(s); // sessão só como HMAC com sal diário
    expect(db.prepare("SELECT reason, count FROM analytics_ingest_rejections ORDER BY reason").all()).toEqual([
      { reason: "FORBIDDEN_FIELD", count: 2 }, { reason: "NOT_OBJECT", count: 1 }, { reason: "SCHEMA_VIOLATION", count: 2 }, { reason: "UNKNOWN_TYPE", count: 1 },
    ]);
  });

  it("deduplica por eventId e agrega por dia com percentis e supressão k<5", () => {
    const db = getAnalyticsDb();
    const ids = sessions(6);
    const events = ids.flatMap((s, i) => [
      ev("session_start", s), ev("page_view", s), ev("page_view", s, { route: "/" }),
      ev("performance_sample", s, { metric: "LCP", value: 1000 + i * 100 }),
      ev("session_end", s, { durationSec: 60 }),
      ...(i < 2 ? [ev("demo_open", s, { demoRoute: "/demos/mines" })] : []),
      ...(i === 0 ? [ev("http_error", s, { endpoint: "/api/wallet/abc", status: 503 }), ev("navigation_error", s, { route: "/nao-existe", kind: "not_found" })] : []),
    ]);
    expect(ingestEvents(db, events).accepted).toBe(events.length);
    expect(ingestEvents(db, events.slice(0, 10))).toEqual({ accepted: 0, duplicates: 10, rejected: 0 });
    const s = summary(db, parseRange("today", null, null));
    expect(s.totals).toMatchObject({ sessions: 6, visitorDays: 6, pageViews: 12, demoOpens: 2, avgSessionSec: 60 });
    expect(s.topPages.find((p) => p.route === "/catalog")).toMatchObject({ views: 6, sessions: 6, suppressed: false });
    expect(s.topDemos[0]).toMatchObject({ route: "/demos/mines", views: null, sessions: null, suppressed: true });
    expect(s.performance).toEqual([expect.objectContaining({ route: "/catalog", metric: "LCP", samples: 6, p50: 1200, p75: 1400, p95: 1500, suppressed: false })]);
    expect(s.errors).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "http", target: "/api/wallet", status: 503, count: 1 }), expect.objectContaining({ kind: "navigation:not_found", target: "/other" })]));
    expect(s.meta.dataOrigin).toBe("LOCAL_TELEMETRY");
    aggregateDay(db, localDayHour(new Date()).day); // idempotente
    expect(summary(db, parseRange("today", null, null)).totals.pageViews).toBe(12);
  });

  it("inferência por complemento: um único bucket suprimido não é recuperável por total − visíveis; percentis com poucas amostras ficam ocultos", () => {
    const db = getAnalyticsDb();
    const many = sessions(8).flatMap((s) => [ev("session_start", s), ev("page_view", s, { route: "/catalog" }), ev("page_view", s, { route: "/" })]);
    const few = sessions(2).flatMap((s) => [ev("session_start", s, { device: "desktop" }), ev("page_view", s, { route: "/ajuda", device: "desktop" }), ev("performance_sample", s, { route: "/ajuda", metric: "LCP", value: 900, device: "desktop" })]);
    ingestEvents(db, [...many, ...few]);
    const s = summary(db, parseRange("today", null, null));
    const pages = Object.fromEntries(s.topPages.map((p) => [p.route, p]));
    expect(pages["/ajuda"].suppressed).toBe(true);
    // Sem supressão secundária: pageViews(20) − /catalog(8) − /(8) = 2 → visitas exatas de /ajuda.
    expect(s.topPages.filter((p) => p.suppressed).length).toBeGreaterThanOrEqual(2);
    expect(s.devices.map((d) => d.sessions)).toEqual([null, null]); // mobile(8) também oculto: total − mobile revelaria desktop(2)
    expect(s.performance).toEqual([expect.objectContaining({ route: "/ajuda", metric: "LCP", samples: 2, p50: null, p75: null, p95: null, suppressed: true })]);
  });

  it("filtros de período e retenção (brutos 30 d; sal descartado após 2 d)", () => {
    expect(() => parseRange("custom", "2026-01-10", "2026-01-01")).toThrow();
    expect(() => parseRange("custom", "2025-01-01", "2025-12-31")).toThrow();
    expect(parseRange("custom", "2026-11-01", "2026-11-30", new Date("2026-12-09T12:00:00Z"))).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
    expect(parseRange("yesterday", null, null, new Date("2026-12-09T02:00:00Z"))).toMatchObject({ from: "2026-12-07" }); // 23h de 08/12 em SP
    const db = getAnalyticsDb();
    const old = new Date(Date.now() - 40 * 86_400_000);
    ingestEvents(db, [ev("page_view", crypto.randomUUID())], old);
    ingestEvents(db, [ev("page_view", crypto.randomUUID())]);
    purgeExpired(db, new Date(), true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM analytics_events").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM analytics_salts").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM analytics_daily_aggregates").get()).toEqual({ n: 2 }); // agregado antigo preservado (400 d)
  });

  it("CSV neutraliza fórmulas", () => {
    expect(toCsv([{ a: "=HYPERLINK(\"x\")", b: "+1", c: "-2", d: "@SUM(A1)", e: "ok, \"q\"" }])).toBe('﻿a,b,c,d,e\r\n"\'=HYPERLINK(""x"")",\'+1,\'-2,\'@SUM(A1),"ok, ""q"""\r\n');
  });

  it("HTTP: ingestão só pelo BFF interno; painel por permissão; exportação exige MFA + permissão de auditoria e é auditada", async () => {
    const batch = { events: sessions(5).map((s) => ev("page_view", s)) };
    const anon = await ingestRoute.POST(new NextRequest("http://admin.localhost:3310/api/v1/internal/analytics/events", { method: "POST", body: JSON.stringify(batch) }));
    expect(anon.status).toBe(401);
    const ok = await ingestRoute.POST(makeScopedReq("/api/v1/internal/analytics/events", { method: "POST", scope: "PLAYER", body: batch }));
    expect(ok.status).toBe(202);
    expect((await ingestRoute.POST(makeScopedReq("/x", { method: "POST", scope: "PLAYER", body: { events: [] } }))).status).toBe(400);
    recordSamples(getAnalyticsDb(), [{ service: "redis", label: "Redis", status: "HEALTHY", latencyMs: 1, detail: "" }]);

    // Contrato SECURITY-03 V2: SUPPORT sem admin:analytics:read; ADMIN sem admin:analytics:export; SUPER_ADMIN exporta.
    const support = await loginScoped("support@lab.igaming.test");
    const analyst = await loginScoped("security@lab.igaming.test");
    const admin = await loginScoped("admin.one@lab.igaming.test");
    const superAdmin = await loginScoped("superadmin@lab.igaming.test");
    expect((await summaryRoute.GET(makeScopedReq("/api/v1/admin/analytics/summary?range=today", { jar: support }))).status).toBe(403);
    const sum = await summaryRoute.GET(makeScopedReq("/api/v1/admin/analytics/summary?range=today", { jar: analyst }));
    expect(sum.status).toBe(200);
    const body = (await sum.json()) as { totals: { pageViews: number }; availability: { service: string; availabilityPct: number }[] };
    expect(body.totals.pageViews).toBe(5);
    expect(body.availability).toEqual(expect.arrayContaining([expect.objectContaining({ service: "redis", availabilityPct: 100 })]));
    expect((await summaryRoute.GET(makeScopedReq("/api/v1/admin/analytics/summary?range=custom&from=x", { jar: analyst }))).status).toBe(400);
    expect((await reportsRoute.GET(makeScopedReq("/api/v1/admin/reports?report=admin-activity&range=today", { jar: support }))).status).toBe(403);
    expect((await exportRoute.GET(makeScopedReq("/api/v1/admin/reports/export?report=access&range=today", { jar: support }))).status).toBe(403);
    expect((await exportRoute.GET(makeScopedReq("/api/v1/admin/reports/export?report=access&range=today", { jar: admin }))).status).toBe(403);
    expect((await reportsRoute.GET(makeScopedReq("/api/v1/admin/reports?report=nope", { jar: analyst }))).status).toBe(400);

    const csv = await exportRoute.GET(makeScopedReq("/api/v1/admin/reports/export?report=access&range=today", { jar: superAdmin }));
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(await csv.text()).toContain("pagina,/catalog,5,5");
    const audit = getDb().prepare("SELECT resource_id, actor_id FROM audit_logs WHERE action = 'REPORT_EXPORTED'").all();
    expect(audit).toEqual([{ resource_id: "access", actor_id: superAdmin.userId }]);
  });
});
