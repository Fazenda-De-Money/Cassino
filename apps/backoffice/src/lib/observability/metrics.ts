import crypto from "node:crypto";
import os from "node:os";
import { getDb } from "@/db";
import { probeServices, type ServiceSample } from "@/lib/analytics/monitor";
import { getAnalyticsDb } from "@/lib/analytics/store";

const LATENCY_CAP = 500;
const HIST_BUCKETS_MS = [10, 50, 100, 250, 500, 1000, 2500] as const;
const SENSITIVE_KEY_RE = /(password|passphrase|token|secret|mfa|totp|cookie|authorization|apikey|api_key|email|message|cpf|phone)/i;

interface HttpBucket {
  counts: { c2xx: number; c4xx: number; c5xx: number; total: number };
  latenciesMs: number[];
}

const g = globalThis as unknown as { __czObsState?: { startedAt: number; routes: Map<string, HttpBucket> } };
const state = (g.__czObsState ??= { startedAt: Date.now(), routes: new Map() });

export interface LocalAlert {
  code: "SERVICE_UNAVAILABLE" | "SERVICE_DEGRADED" | "HIGH_ERROR_RATE" | "HIGH_LATENCY_P95" | "HIGH_MEMORY_RSS";
  severity: "critical" | "warning";
  target: string;
  detail: string;
}

export interface ObservabilitySnapshot {
  generatedAt: string;
  uptimeSeconds: number;
  process: { rssMb: number; heapUsedMb: number; cpuUserMs: number; cpuSystemMs: number; loadAvg1m: number };
  db: { activeSessions: number; analyticsEventsTotal: number };
  http: {
    requestsTotal: number;
    error5xxTotal: number;
    errorRatePct: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    byRoute: Array<{ route: string; total: number; c2xx: number; c4xx: number; c5xx: number; p95Ms: number }>;
  };
  services: ServiceSample[];
  alerts: LocalAlert[];
}

export function resolveCorrelationId(headers: Pick<Headers, "get">): string {
  const reqId = (headers.get("x-request-id") ?? "").trim();
  if (/^[a-zA-Z0-9._-]{8,96}$/.test(reqId)) return reqId;
  const tp = (headers.get("traceparent") ?? "").trim();
  const match = /^00-([a-f0-9]{32})-[a-f0-9]{16}-[a-f0-9]{2}$/.exec(tp);
  if (match) return match[1];
  return `corr_${crypto.randomUUID()}`;
}

/** Redaciona recursivamente senhas, tokens, segredos MFA e PII antes de registrar logs estruturados. */
export function redactLogPayload(input: unknown, depth = 0): unknown {
  if (depth > 4 || input === null || typeof input !== "object") return input;
  if (Array.isArray(input)) return input.slice(0, 20).map((item) => redactLogPayload(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    out[k] = SENSITIVE_KEY_RE.test(k) ? "[REDACTED]" : redactLogPayload(v, depth + 1);
  }
  return out;
}

export function recordHttpMetric(route: string, status: number, latencyMs: number): void {
  const cleanRoute = route.replace(/\?.*$/, "").slice(0, 120) || "/";
  let b = state.routes.get(cleanRoute);
  if (!b) {
    b = { counts: { c2xx: 0, c4xx: 0, c5xx: 0, total: 0 }, latenciesMs: [] };
    state.routes.set(cleanRoute, b);
  }
  b.counts.total += 1;
  if (status >= 500) b.counts.c5xx += 1;
  else if (status >= 400) b.counts.c4xx += 1;
  else b.counts.c2xx += 1;
  b.latenciesMs.push(Math.max(0, Math.round(latencyMs * 100) / 100));
  if (b.latenciesMs.length > LATENCY_CAP) b.latenciesMs.shift();
}

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function evaluateLocalAlerts(s: Omit<ObservabilitySnapshot, "alerts">): LocalAlert[] {
  const alerts: LocalAlert[] = [];
  for (const svc of s.services) {
    if (svc.status === "UNAVAILABLE") {
      alerts.push({ code: "SERVICE_UNAVAILABLE", severity: "critical", target: svc.service, detail: svc.detail });
    } else if (svc.status === "DEGRADED") {
      alerts.push({ code: "SERVICE_DEGRADED", severity: "warning", target: svc.service, detail: svc.detail });
    }
  }
  if (s.http.requestsTotal >= 10 && s.http.errorRatePct > 5) {
    alerts.push({ code: "HIGH_ERROR_RATE", severity: "critical", target: "backoffice_http", detail: `Taxa 5xx em ${s.http.errorRatePct}%` });
  }
  if (s.http.p95Ms > 1000) {
    alerts.push({ code: "HIGH_LATENCY_P95", severity: "warning", target: "backoffice_http", detail: `p95 em ${s.http.p95Ms} ms` });
  }
  if (s.process.rssMb > 768) {
    alerts.push({ code: "HIGH_MEMORY_RSS", severity: "warning", target: "node_process", detail: `RSS em ${s.process.rssMb} MB` });
  }
  return alerts;
}

export async function collectObservabilitySnapshot(samples?: ServiceSample[]): Promise<ObservabilitySnapshot> {
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  const services = samples ?? (await probeServices());

  let activeSessions = 0;
  let analyticsEventsTotal = 0;
  try {
    activeSessions = (getDb().prepare("SELECT COUNT(*) AS c FROM sessions WHERE revoked_at IS NULL").get() as { c: number }).c;
  } catch { /* banco indisponível em teste isolado */ }
  try {
    analyticsEventsTotal = (getAnalyticsDb().prepare("SELECT COUNT(*) AS c FROM analytics_events").get() as { c: number }).c;
  } catch { /* banco indisponível */ }

  const allLat: number[] = [];
  let requestsTotal = 0;
  let error5xxTotal = 0;
  const byRoute: ObservabilitySnapshot["http"]["byRoute"] = [];
  for (const [route, b] of state.routes.entries()) {
    requestsTotal += b.counts.total;
    error5xxTotal += b.counts.c5xx;
    allLat.push(...b.latenciesMs);
    const sorted = [...b.latenciesMs].sort((x, y) => x - y);
    byRoute.push({ route, ...b.counts, p95Ms: pct(sorted, 95) });
  }
  allLat.sort((x, y) => x - y);
  const errorRatePct = requestsTotal > 0 ? Math.round((error5xxTotal / requestsTotal) * 10000) / 100 : 0;

  const partial = {
    generatedAt: new Date().toISOString(),
    uptimeSeconds: Math.round((Date.now() - state.startedAt) / 1000),
    process: {
      rssMb: Math.round((mem.rss / 1048576) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
      cpuUserMs: Math.round(cpu.user / 1000),
      cpuSystemMs: Math.round(cpu.system / 1000),
      loadAvg1m: Math.round(os.loadavg()[0] * 100) / 100,
    },
    db: { activeSessions, analyticsEventsTotal },
    http: { requestsTotal, error5xxTotal, errorRatePct, p50Ms: pct(allLat, 50), p95Ms: pct(allLat, 95), p99Ms: pct(allLat, 99), byRoute },
    services,
  };
  return { ...partial, alerts: evaluateLocalAlerts(partial) };
}

export function renderPrometheusText(s: ObservabilitySnapshot): string {
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const lines = [
    "# HELP corezero_process_resident_memory_bytes Resident memory bytes",
    "# TYPE corezero_process_resident_memory_bytes gauge",
    `corezero_process_resident_memory_bytes ${Math.round(s.process.rssMb * 1048576)}`,
    "# HELP corezero_pam_active_sessions Active PAM sessions",
    "# TYPE corezero_pam_active_sessions gauge",
    `corezero_pam_active_sessions ${s.db.activeSessions}`,
    "# HELP corezero_http_requests_total HTTP requests tracked in process",
    "# TYPE corezero_http_requests_total counter",
    `corezero_http_requests_total ${s.http.requestsTotal}`,
    "# HELP corezero_http_errors_5xx_total HTTP 5xx errors tracked in process",
    "# TYPE corezero_http_errors_5xx_total counter",
    `corezero_http_errors_5xx_total ${s.http.error5xxTotal}`,
    "# HELP corezero_http_latency_ms Observed HTTP latency quantiles in ms",
    "# TYPE corezero_http_latency_ms summary",
    `corezero_http_latency_ms{quantile="0.5"} ${s.http.p50Ms}`,
    `corezero_http_latency_ms{quantile="0.95"} ${s.http.p95Ms}`,
    `corezero_http_latency_ms{quantile="0.99"} ${s.http.p99Ms}`,
    "# HELP corezero_service_up Local dependency status (1=HEALTHY,0.5=DEGRADED,0=DOWN)",
    "# TYPE corezero_service_up gauge",
  ];
  for (const svc of s.services) {
    const val = svc.status === "HEALTHY" ? 1 : svc.status === "DEGRADED" ? 0.5 : 0;
    lines.push(`corezero_service_up{service="${esc(svc.service)}",status="${esc(svc.status)}"} ${val}`);
  }
  lines.push("# HELP corezero_local_alerts_active Active local alert rules", "# TYPE corezero_local_alerts_active gauge");
  lines.push(`corezero_local_alerts_active ${s.alerts.length}`);
  void HIST_BUCKETS_MS;
  return `${lines.join("\n")}\n`;
}

export function resetObsForTests(): void {
  state.routes.clear();
}
