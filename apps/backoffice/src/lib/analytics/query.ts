import type { DatabaseSync } from "node:sqlite";
import { ServiceError } from "@/lib/services/auth-service";
import { aggregateDirtyDays, localDayHour, purgeExpired } from "./store";

export const K_ANONYMITY = 5;
const MAX_RANGE_DAYS = 90;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface DayRange {
  from: string;
  to: string;
  preset: string;
}

function shift(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function parseRange(preset: string | null, from: string | null, to: string | null, at = new Date()): DayRange {
  const today = localDayHour(at).day;
  switch (preset ?? "7d") {
    case "today":
      return { from: today, to: today, preset: "today" };
    case "yesterday":
      return { from: shift(today, -1), to: shift(today, -1), preset: "yesterday" };
    case "7d":
      return { from: shift(today, -6), to: today, preset: "7d" };
    case "30d":
      return { from: shift(today, -29), to: today, preset: "30d" };
    case "custom": {
      if (!from || !to || !DAY_RE.test(from) || !DAY_RE.test(to) || from > to || to > today) {
        throw new ServiceError(400, "ANALYTICS_INVALID_RANGE", "Intervalo inválido (AAAA-MM-DD, início ≤ fim ≤ hoje).");
      }
      const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
      if (span > MAX_RANGE_DAYS) throw new ServiceError(400, "ANALYTICS_RANGE_TOO_LONG", `Intervalo máximo de ${MAX_RANGE_DAYS} dias.`);
      return { from, to, preset: "custom" };
    }
    default:
      throw new ServiceError(400, "ANALYTICS_INVALID_RANGE", "Período inválido.");
  }
}

/** Supressão k-anônima: buckets com menos de 5 sessões não exibem contagem exata. */
const kSafe = (sessions: number) => (sessions >= K_ANONYMITY ? sessions : null);

/**
 * Supressão secundária (INTEGRATION-03): com o total exibido, um único bucket suprimido seria obtido por subtração
 * (total − visíveis). Quando a lista está completa e só um bucket foi suprimido, o menor visível também é suprimido.
 */
function suppressComplement<T extends { sessions: number }>(rows: T[], complete: boolean): Set<T> {
  const hidden = new Set(rows.filter((r) => kSafe(r.sessions) === null));
  if (complete && hidden.size === 1 && rows.length > 1) {
    const smallestVisible = rows.filter((r) => !hidden.has(r)).sort((a, b) => a.sessions - b.sessions)[0];
    if (smallestVisible) hidden.add(smallestVisible);
  }
  return hidden;
}

export function summary(db: DatabaseSync, range: DayRange) {
  purgeExpired(db);
  aggregateDirtyDays(db);
  const args = [range.from, range.to];
  const days = db.prepare("SELECT * FROM analytics_daily_aggregates WHERE day BETWEEN ? AND ? ORDER BY day").all(...args) as {
    day: string; visitors: number; sessions: number; page_views: number; demo_opens: number; avg_session_sec: number | null; updated_at: string;
  }[];
  const sum = (k: "visitors" | "sessions" | "page_views" | "demo_opens") => days.reduce((n, d) => n + d[k], 0);
  const durations = days.filter((d) => d.avg_session_sec !== null);
  const top = (kind: "page" | "demo") => {
    const rows = db
      .prepare(`SELECT route, SUM(views) AS views, SUM(sessions) AS sessions FROM analytics_page_metrics WHERE kind = ? AND day BETWEEN ? AND ? GROUP BY route ORDER BY views DESC LIMIT 16`)
      .all(kind, ...args) as { route: string; views: number; sessions: number }[];
    const shown = rows.slice(0, 15);
    const hidden = suppressComplement(shown, rows.length <= 15);
    return shown.map((r) => ({ route: r.route, views: hidden.has(r) ? null : r.views, sessions: hidden.has(r) ? null : r.sessions, suppressed: hidden.has(r) }));
  };
  const deviceRows = db
    .prepare("SELECT device, SUM(sessions) AS sessions, SUM(views) AS views FROM analytics_page_metrics WHERE kind = 'page' AND day BETWEEN ? AND ? GROUP BY device ORDER BY sessions DESC")
    .all(...args) as { device: string; sessions: number; views: number }[];
  const hiddenDevices = suppressComplement(deviceRows, true);
  const devices = deviceRows.map((d) => ({ device: d.device, sessions: hiddenDevices.has(d) ? null : d.sessions, views: hiddenDevices.has(d) ? null : d.views }));
  // Percentis de desempenho com poucas amostras descreveriam visitas individuais: exibidos só com k amostras.
  const performance = (db
    .prepare(
      `SELECT route, metric, SUM(samples) AS samples,
         ROUND(SUM(p50 * samples) / SUM(samples), 3) AS p50, ROUND(SUM(p75 * samples) / SUM(samples), 3) AS p75, ROUND(SUM(p95 * samples) / SUM(samples), 3) AS p95
       FROM analytics_performance_metrics WHERE day BETWEEN ? AND ? GROUP BY route, metric ORDER BY route, metric`,
    )
    .all(...args) as { samples: number; p50: number | null; p75: number | null; p95: number | null }[]).map((r) =>
    r.samples >= K_ANONYMITY ? { ...r, suppressed: false } : { ...r, p50: null, p75: null, p95: null, suppressed: true },
  );
  const errors = db
    .prepare("SELECT kind, target, status, SUM(count) AS count FROM analytics_error_metrics WHERE day BETWEEN ? AND ? GROUP BY kind, target, status ORDER BY count DESC LIMIT 30")
    .all(...args);
  const rejections = db.prepare("SELECT reason, SUM(count) AS count FROM analytics_ingest_rejections WHERE day BETWEEN ? AND ? GROUP BY reason").all(...args);
  const lastEvent = db.prepare("SELECT MAX(received_at) AS at FROM analytics_events").get() as { at: string | null };
  return {
    range,
    totals: {
      visitorDays: sum("visitors"),
      sessions: sum("sessions"),
      pageViews: sum("page_views"),
      demoOpens: sum("demo_opens"),
      avgSessionSec: durations.length ? Math.round(durations.reduce((n, d) => n + (d.avg_session_sec ?? 0), 0) / durations.length) : null,
    },
    series: days.map((d) => ({ day: d.day, visitors: d.visitors, sessions: d.sessions, pageViews: d.page_views, demoOpens: d.demo_opens })),
    topPages: top("page"),
    topDemos: top("demo"),
    devices,
    performance,
    errors,
    rejections,
    meta: {
      lastUpdated: days.map((d) => d.updated_at).sort().at(-1) ?? null,
      lastEventAt: lastEvent.at,
      dataOrigin: days.length ? "LOCAL_TELEMETRY" : "NO_DATA",
      kAnonymity: K_ANONYMITY,
      timezone: "America/Sao_Paulo",
    },
  };
}

export function availability(db: DatabaseSync, range: DayRange) {
  const rows = db
    .prepare(
      `SELECT service, COUNT(*) AS samples, SUM(status = 'HEALTHY') AS healthy, SUM(status = 'DEGRADED') AS degraded,
         SUM(status = 'UNAVAILABLE') AS unavailable, SUM(status = 'UNKNOWN') AS unknown, ROUND(AVG(latency_ms)) AS avg_latency_ms
       FROM analytics_service_checks WHERE day BETWEEN ? AND ? GROUP BY service`,
    )
    .all(range.from, range.to) as { service: string; samples: number; healthy: number; degraded: number; unavailable: number; unknown: number; avg_latency_ms: number | null }[];
  return rows.map((r) => {
    const known = r.samples - r.unknown;
    return { ...r, availabilityPct: known > 0 ? Math.round(((r.healthy + r.degraded) / known) * 10_000) / 100 : null };
  });
}

/** UTC de início/fim de um intervalo de dias locais (para consultar audit_logs, gravado em UTC). */
function utcBounds(range: DayRange): [string, string] {
  return [new Date(`${range.from}T00:00:00-03:00`).toISOString(), new Date(`${shift(range.to, 1)}T00:00:00-03:00`).toISOString()];
}

const AUTH_FAILURE_ACTIONS = ["LOGIN_FAILED", "LOGIN_MFA_FAILED", "LOGIN_BLOCKED_STATUS", "ADMIN_LOGIN_DENIED_PLAYER", "PLAYER_LOGIN_DENIED_ADMIN", "MFA_BRUTE_FORCE_DETECTED"];

/** Falhas de autenticação agregadas por dia/ação a partir da trilha do PAM (sem identidade, IP ou e-mail). */
export function authFailures(pam: DatabaseSync, range: DayRange) {
  const [a, b] = utcBounds(range);
  const marks = AUTH_FAILURE_ACTIONS.map(() => "?").join(",");
  return pam
    .prepare(
      `SELECT substr(datetime(created_at, '-3 hours'), 1, 10) AS day, action, COUNT(*) AS count
       FROM audit_logs WHERE action IN (${marks}) AND created_at >= ? AND created_at < ? GROUP BY day, action ORDER BY day, action`,
    )
    .all(...AUTH_FAILURE_ACTIONS, a, b) as { day: string; action: string; count: number }[];
}

export function contentPublished(pam: DatabaseSync) {
  return pam
    .prepare(
      `SELECT i.id, i.type, v.version, v.title, v.position, v.published_at, v.schedule_start, v.schedule_end, u.synthetic_handle AS published_by
       FROM cms_items i JOIN cms_versions v ON v.item_id = i.id AND v.version = i.published_version
       LEFT JOIN users u ON u.id = v.published_by WHERE i.archived_at IS NULL ORDER BY i.type, v.position`,
    )
    .all();
}

export function contentAudit(pam: DatabaseSync, range: DayRange) {
  const [a, b] = utcBounds(range);
  return pam
    .prepare(
      `SELECT a.created_at, a.action, a.outcome, a.resource_type, a.resource_id, a.actor_role, u.synthetic_handle AS actor, a.justification
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.resource_type IN ('cms_item', 'cms_asset') AND a.created_at >= ? AND a.created_at < ? ORDER BY a.seq DESC LIMIT 1000`,
    )
    .all(a, b);
}

/** Atividade administrativa agregada (contagem por dia/ação/papel), sem detalhes de alvo ou PII. */
export function adminActivity(pam: DatabaseSync, range: DayRange) {
  const [a, b] = utcBounds(range);
  return pam
    .prepare(
      `SELECT substr(datetime(created_at, '-3 hours'), 1, 10) AS day, action, actor_role, outcome, COUNT(*) AS count
       FROM audit_logs WHERE actor_role IN ('SUPPORT','FINANCIAL_ANALYST','SECURITY_ANALYST','COMPLIANCE','ADMIN','SUPER_ADMIN')
         AND created_at >= ? AND created_at < ? GROUP BY day, action, actor_role, outcome ORDER BY day DESC, count DESC LIMIT 2000`,
    )
    .all(a, b);
}

/** CSV com proteção contra CSV/formula injection (prefixo ' em células iniciadas por = + - @ tab CR). */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "﻿";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `﻿${[cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n")}\r\n`;
}
