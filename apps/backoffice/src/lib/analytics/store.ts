import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { type AnalyticsEvent, EventSchema, rejectionReason } from "./events";

export const ANALYTICS_TZ = "America/Sao_Paulo";
export const RETENTION = { rawDays: 30, serviceCheckDays: 30, aggregateDays: 400, rejectionDays: 90, saltDays: 2 } as const;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS analytics_events (
    event_id TEXT PRIMARY KEY, received_at TEXT NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL,
    type TEXT NOT NULL, route TEXT NOT NULL, device TEXT NOT NULL, session_hash TEXT NOT NULL, visitor_hash TEXT,
    demo_route TEXT, metric TEXT, value REAL, status INTEGER, error_kind TEXT, endpoint TEXT, duration_sec INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_ae_day_type ON analytics_events(day, type);
  CREATE TABLE IF NOT EXISTS analytics_salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS analytics_dirty_days (day TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS analytics_daily_aggregates (
    day TEXT PRIMARY KEY, visitors INTEGER NOT NULL, sessions INTEGER NOT NULL, page_views INTEGER NOT NULL,
    demo_opens INTEGER NOT NULL, avg_session_sec INTEGER, events INTEGER NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS analytics_page_metrics (
    day TEXT NOT NULL, kind TEXT NOT NULL, route TEXT NOT NULL, device TEXT NOT NULL, views INTEGER NOT NULL, sessions INTEGER NOT NULL,
    PRIMARY KEY (day, kind, route, device)
  );
  CREATE TABLE IF NOT EXISTS analytics_error_metrics (
    day TEXT NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL, status INTEGER NOT NULL, count INTEGER NOT NULL,
    PRIMARY KEY (day, kind, target, status)
  );
  CREATE TABLE IF NOT EXISTS analytics_performance_metrics (
    day TEXT NOT NULL, route TEXT NOT NULL, device TEXT NOT NULL, metric TEXT NOT NULL,
    samples INTEGER NOT NULL, p50 REAL NOT NULL, p75 REAL NOT NULL, p95 REAL NOT NULL,
    PRIMARY KEY (day, route, device, metric)
  );
  CREATE TABLE IF NOT EXISTS analytics_ingest_rejections (day TEXT NOT NULL, reason TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, reason));
  CREATE TABLE IF NOT EXISTS analytics_service_checks (
    checked_at TEXT NOT NULL, day TEXT NOT NULL, service TEXT NOT NULL, status TEXT NOT NULL, latency_ms INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_asc_day ON analytics_service_checks(day, service);
  CREATE TABLE IF NOT EXISTS analytics_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

let cached: { db: DatabaseSync; file: string } | null = null;

/** Banco próprio (fora do SQLite transacional do PAM) para não disputar escrita com sessões/auditoria. */
export function analyticsDbPath(): string {
  if (process.env.IGC_ANALYTICS_DB_PATH) return process.env.IGC_ANALYTICS_DB_PATH;
  const pam = process.env.IGC_DB_PATH || path.join(process.cwd(), "data", "igaming-core-pam.db");
  return path.join(path.dirname(path.resolve(pam)), "analytics.db");
}

export function getAnalyticsDb(): DatabaseSync {
  const file = analyticsDbPath();
  if (cached?.file === file) return cached.db;
  cached?.db.close();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const { DatabaseSync: Ctor } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const db = new Ctor(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;");
  db.exec(SCHEMA);
  cached = { db, file };
  return db;
}

export function resetAnalyticsDbForTests(): void {
  cached?.db.close();
  cached = null;
}

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ANALYTICS_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });

/** Dia/hora no fuso de operação (America/Sao_Paulo); timestamps continuam gravados em UTC. */
export function localDayHour(at: Date): { day: string; hour: number } {
  const parts = Object.fromEntries(dayFmt.formatToParts(at).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

function daySalt(db: DatabaseSync, day: string): string {
  const row = db.prepare("SELECT salt FROM analytics_salts WHERE day = ?").get(day) as { salt: string } | undefined;
  if (row) return row.salt;
  const salt = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT OR IGNORE INTO analytics_salts (day, salt) VALUES (?, ?)").run(day, salt);
  return (db.prepare("SELECT salt FROM analytics_salts WHERE day = ?").get(day) as { salt: string }).salt;
}

/** Hash com sal diário descartado após 2 dias: impossível ligar a mesma pessoa entre dias. */
const pseudo = (salt: string, id: string) => crypto.createHmac("sha256", salt).update(id).digest("hex").slice(0, 32);

export interface IngestResult {
  accepted: number;
  duplicates: number;
  rejected: number;
}

export function ingestEvents(db: DatabaseSync, raw: unknown[], at = new Date()): IngestResult {
  const { day, hour } = localDayHour(at);
  const result: IngestResult = { accepted: 0, duplicates: 0, rejected: 0 };
  const reasons = new Map<string, number>();
  db.exec("BEGIN IMMEDIATE");
  try {
    const salt = daySalt(db, day);
    const insert = db.prepare(
      `INSERT OR IGNORE INTO analytics_events (event_id, received_at, day, hour, type, route, device, session_hash, visitor_hash,
         demo_route, metric, value, status, error_kind, endpoint, duration_sec) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const item of raw) {
      const parsed = EventSchema.safeParse(item);
      if (!parsed.success) {
        result.rejected++;
        const r = rejectionReason(item);
        reasons.set(r, (reasons.get(r) ?? 0) + 1);
        continue;
      }
      const e: AnalyticsEvent = parsed.data;
      const changes = insert.run(
        e.eventId, at.toISOString(), day, hour, e.type, e.route, e.device, pseudo(salt, e.sessionId), e.visitorId ? pseudo(salt, e.visitorId) : null,
        e.type === "demo_open" ? e.demoRoute : null,
        e.type === "performance_sample" ? e.metric : null,
        e.type === "performance_sample" ? e.value : null,
        e.type === "http_error" ? e.status : null,
        e.type === "navigation_error" ? e.kind : null,
        e.type === "http_error" ? e.endpoint : null,
        e.type === "session_end" ? e.durationSec : null,
      ).changes;
      if (Number(changes) === 1) result.accepted++;
      else result.duplicates++;
    }
    for (const [reason, n] of reasons) {
      db.prepare("INSERT INTO analytics_ingest_rejections (day, reason, count) VALUES (?, ?, ?) ON CONFLICT(day, reason) DO UPDATE SET count = count + excluded.count").run(day, reason, n);
    }
    if (result.accepted) db.prepare("INSERT OR IGNORE INTO analytics_dirty_days (day) VALUES (?)").run(day);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return result;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

/** Recalcula (idempotente: apaga e regrava) os agregados de um dia a partir dos eventos brutos. */
export function aggregateDay(db: DatabaseSync, day: string): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const t of ["analytics_daily_aggregates", "analytics_page_metrics", "analytics_error_metrics", "analytics_performance_metrics"]) {
      db.prepare(`DELETE FROM ${t} WHERE day = ?`).run(day);
    }
    const totals = db
      .prepare(
        `SELECT COUNT(DISTINCT COALESCE(visitor_hash, session_hash)) AS visitors, COUNT(DISTINCT session_hash) AS sessions,
           SUM(type = 'page_view') AS page_views, SUM(type = 'demo_open') AS demo_opens,
           CAST(AVG(CASE WHEN type = 'session_end' THEN duration_sec END) AS INTEGER) AS avg_session_sec, COUNT(*) AS events
         FROM analytics_events WHERE day = ?`,
      )
      .get(day) as { visitors: number; sessions: number; page_views: number | null; demo_opens: number | null; avg_session_sec: number | null; events: number };
    if (totals.events > 0) {
      db.prepare("INSERT INTO analytics_daily_aggregates VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
        day, totals.visitors, totals.sessions, totals.page_views ?? 0, totals.demo_opens ?? 0, totals.avg_session_sec, totals.events, new Date().toISOString(),
      );
    }
    db.prepare(
      `INSERT INTO analytics_page_metrics (day, kind, route, device, views, sessions)
       SELECT day, 'page', route, device, COUNT(*), COUNT(DISTINCT session_hash) FROM analytics_events WHERE day = ? AND type = 'page_view' GROUP BY route, device
       UNION ALL
       SELECT day, 'demo', demo_route, device, COUNT(*), COUNT(DISTINCT session_hash) FROM analytics_events WHERE day = ? AND type = 'demo_open' GROUP BY demo_route, device`,
    ).run(day, day);
    db.prepare(
      `INSERT INTO analytics_error_metrics (day, kind, target, status, count)
       SELECT day, 'http', endpoint, status, COUNT(*) FROM analytics_events WHERE day = ? AND type = 'http_error' GROUP BY endpoint, status
       UNION ALL
       SELECT day, 'navigation:' || error_kind, route, 0, COUNT(*) FROM analytics_events WHERE day = ? AND type = 'navigation_error' GROUP BY error_kind, route`,
    ).run(day, day);
    const perf = db
      .prepare("SELECT route, device, metric, value FROM analytics_events WHERE day = ? AND type = 'performance_sample' ORDER BY route, device, metric, value")
      .all(day) as { route: string; device: string; metric: string; value: number }[];
    const groups = new Map<string, number[]>();
    for (const r of perf) {
      const k = `${r.route}\u0000${r.device}\u0000${r.metric}`;
      groups.set(k, [...(groups.get(k) ?? []), r.value]);
    }
    const ins = db.prepare("INSERT INTO analytics_performance_metrics VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const [k, values] of groups) {
      const [route, device, metric] = k.split("\u0000");
      ins.run(day, route, device, metric, values.length, percentile(values, 0.5), percentile(values, 0.75), percentile(values, 0.95));
    }
    db.prepare("DELETE FROM analytics_dirty_days WHERE day = ?").run(day);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function aggregateDirtyDays(db: DatabaseSync): string[] {
  const days = (db.prepare("SELECT day FROM analytics_dirty_days ORDER BY day").all() as { day: string }[]).map((r) => r.day);
  for (const d of days) aggregateDay(db, d);
  return days;
}

function dayMinus(at: Date, days: number): string {
  return localDayHour(new Date(at.getTime() - days * 86_400_000)).day;
}

/** Retenção: brutos 30 d, sondas 30 d, rejeições 90 d, agregados 400 d, sal diário 2 d. Roda no máximo 1×/hora. */
export function purgeExpired(db: DatabaseSync, at = new Date(), force = false): boolean {
  const last = db.prepare("SELECT value FROM analytics_meta WHERE key = 'last_purge'").get() as { value: string } | undefined;
  if (!force && last && at.getTime() - Date.parse(last.value) < 3_600_000) return false;
  aggregateDirtyDays(db);
  db.prepare("DELETE FROM analytics_events WHERE day < ?").run(dayMinus(at, RETENTION.rawDays));
  db.prepare("DELETE FROM analytics_service_checks WHERE day < ?").run(dayMinus(at, RETENTION.serviceCheckDays));
  db.prepare("DELETE FROM analytics_ingest_rejections WHERE day < ?").run(dayMinus(at, RETENTION.rejectionDays));
  db.prepare("DELETE FROM analytics_salts WHERE day < ?").run(dayMinus(at, RETENTION.saltDays));
  for (const t of ["analytics_daily_aggregates", "analytics_page_metrics", "analytics_error_metrics", "analytics_performance_metrics"]) {
    db.prepare(`DELETE FROM ${t} WHERE day < ?`).run(dayMinus(at, RETENTION.aggregateDays));
  }
  db.prepare("INSERT INTO analytics_meta (key, value) VALUES ('last_purge', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(at.toISOString());
  return true;
}
