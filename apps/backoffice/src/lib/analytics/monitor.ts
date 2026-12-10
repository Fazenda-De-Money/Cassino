import net from "node:net";
import type { DatabaseSync } from "node:sqlite";
import { getFinancialCoreConfig } from "@/lib/financial-core/config";
import { probeLocalServicesHealth } from "@/lib/financial-core/bff-service";
import { getAnalyticsDb, localDayHour } from "./store";

export type MonitorStatus = "HEALTHY" | "DEGRADED" | "UNAVAILABLE" | "UNKNOWN";
export const MONITORED = ["player", "backoffice", "pam", "financial_core", "game_engine", "postgresql", "redis"] as const;
export type MonitoredService = (typeof MONITORED)[number];

export interface ServiceSample {
  service: MonitoredService;
  label: string;
  status: MonitorStatus;
  latencyMs: number | null;
  detail: string;
}

const LABELS: Record<MonitoredService, string> = {
  player: "Player",
  backoffice: "Backoffice",
  pam: "PAM (SQLite)",
  financial_core: "Financial Core",
  game_engine: "Game Engine",
  postgresql: "PostgreSQL",
  redis: "Redis",
};

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

function fromProbe(status: string | undefined): MonitorStatus {
  if (status === "ONLINE" || status === "CONNECTED") return "HEALTHY";
  if (status === "DEGRADED") return "DEGRADED";
  if (status === "NOT_CONFIGURED" || status === "MISCONFIGURED" || status === undefined) return "UNKNOWN";
  return "UNAVAILABLE";
}

/** PostgreSQL pelo /readyz do Financial Core (que faz ping no pool); o Backoffice não recebe credenciais do banco. */
async function probePostgres(): Promise<Omit<ServiceSample, "service" | "label">> {
  const cfg = getFinancialCoreConfig();
  if (cfg.configError) return { status: "UNKNOWN", latencyMs: null, detail: "Financial Core não configurado; estado do banco desconhecido." };
  const started = performance.now();
  try {
    const res = await fetch(`${cfg.baseUrl}/readyz`, { signal: AbortSignal.timeout(1500) });
    const body = (await res.json().catch(() => ({}))) as { postgres?: string };
    const latencyMs = Math.round(performance.now() - started);
    if (res.ok) return { status: "HEALTHY", latencyMs, detail: "Pool respondeu ao ping (via /readyz)." };
    return { status: body.postgres === "down" ? "UNAVAILABLE" : "UNKNOWN", latencyMs, detail: `readyz HTTP ${res.status}.` };
  } catch {
    return { status: "UNKNOWN", latencyMs: null, detail: "Financial Core inacessível; estado do banco desconhecido." };
  }
}

/** Redis: PING via TCP somente em loopback (IGC_MONITOR_REDIS_ADDR=host:porta). NOAUTH também prova que responde. */
async function probeRedis(): Promise<Omit<ServiceSample, "service" | "label">> {
  const raw = process.env.IGC_MONITOR_REDIS_ADDR ?? "";
  const m = /^([a-z0-9.:]+):(\d{2,5})$/i.exec(raw);
  if (!m || !LOOPBACK.has(m[1])) return { status: "UNKNOWN", latencyMs: null, detail: "Sonda Redis não configurada (loopback)." };
  const started = performance.now();
  return new Promise((resolve) => {
    const sock = net.connect({ host: m[1], port: Number(m[2]) });
    const done = (r: Omit<ServiceSample, "service" | "label">) => {
      sock.destroy();
      resolve(r);
    };
    sock.setTimeout(1000, () => done({ status: "UNAVAILABLE", latencyMs: null, detail: "Tempo esgotado." }));
    sock.on("error", () => done({ status: "UNAVAILABLE", latencyMs: null, detail: "Conexão recusada." }));
    sock.on("connect", () => sock.write("PING\r\n"));
    sock.on("data", (d) => {
      const latencyMs = Math.round(performance.now() - started);
      const line = d.toString("latin1");
      if (line.startsWith("+PONG")) done({ status: "HEALTHY", latencyMs, detail: "PONG." });
      else if (line.startsWith("-NOAUTH")) done({ status: "HEALTHY", latencyMs, detail: "Responde (requer autenticação)." });
      else done({ status: "DEGRADED", latencyMs, detail: "Resposta inesperada." });
    });
  });
}

export async function probeServices(): Promise<ServiceSample[]> {
  const [probes, pg, redis] = await Promise.all([probeLocalServicesHealth(), probePostgres(), probeRedis()]);
  const byId = Object.fromEntries(probes.map((p) => [p.id, p]));
  const map = (service: MonitoredService, id: string): ServiceSample => {
    const p = byId[id];
    return { service, label: LABELS[service], status: fromProbe(p?.status), latencyMs: p?.latencyMs ?? null, detail: p ? p.detail.slice(0, 160) : "Sem sonda." };
  };
  return [
    map("player", "player_frontend_http"),
    { service: "backoffice", label: LABELS.backoffice, status: "HEALTHY", latencyMs: 0, detail: "Processo respondendo a esta requisição." },
    map("pam", "pam_sqlite"),
    map("financial_core", "financial_core_http"),
    map("game_engine", "game_engine_http"),
    { service: "postgresql", label: LABELS.postgresql, ...pg },
    { service: "redis", label: LABELS.redis, ...redis },
  ];
}

export function recordSamples(db: DatabaseSync, samples: ServiceSample[], at = new Date()): void {
  const { day } = localDayHour(at);
  const ins = db.prepare("INSERT INTO analytics_service_checks (checked_at, day, service, status, latency_ms) VALUES (?, ?, ?, ?, ?)");
  for (const s of samples) ins.run(at.toISOString(), day, s.service, s.status, s.latencyMs);
}

const SAMPLE_EVERY_MS = 60_000;
const g = globalThis as { __czMonitorTimer?: NodeJS.Timeout; __czMonitorLast?: number };

/** Amostra no máximo 1×/min; inicia um timer leve (unref) para a série de disponibilidade não depender de alguém olhando o painel. */
export async function sampleIfStale(force = false): Promise<ServiceSample[] | null> {
  if (!g.__czMonitorTimer && process.env.NODE_ENV !== "test") {
    g.__czMonitorTimer = setInterval(() => void sampleIfStale().catch(() => undefined), SAMPLE_EVERY_MS);
    g.__czMonitorTimer.unref();
  }
  if (!force && g.__czMonitorLast && Date.now() - g.__czMonitorLast < SAMPLE_EVERY_MS - 1000) return null;
  g.__czMonitorLast = Date.now();
  const samples = await probeServices();
  recordSamples(getAnalyticsDb(), samples);
  return samples;
}
