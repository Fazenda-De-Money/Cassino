import "server-only";
import type { ConnectivityKind } from "@/components/ui/ConnectivityBadge";
import { getPlayerServerConfig } from "./config";

export interface LocalServiceStatusItem {
  id:
    | "pam_http"
    | "player_frontend_http"
    | "financial_core_http"
    | "game_engine_http"
    | "sim_report_http"
    | "payment_simulator_http";
  label: string;
  endpoint: string;
  status: Extract<ConnectivityKind, "ONLINE" | "DEGRADED" | "OFFLINE" | "UNAVAILABLE" | "NOT_CONFIGURED">;
  latencyMs: number | null;
  detail: string;
  checkedAt: string;
}

async function probeHttpPaths(
  url: string,
  paths: string[],
  timeoutMs: number,
): Promise<{ ok: boolean; httpStatus: number | null; latencyMs: number | null; body: Record<string, unknown> | null }> {
  const started = performance.now();
  for (const p of paths) {
    try {
      const res = await fetch(`${url}${p}`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Math.round(performance.now() - started);
      let body: Record<string, unknown> | null = null;
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        body = null;
      }
      if (res.ok) {
        return { ok: true, httpStatus: res.status, latencyMs, body };
      }
      if (res.status !== 404 || p === paths[paths.length - 1]) {
        return { ok: false, httpStatus: res.status, latencyMs, body };
      }
    } catch {
      return { ok: false, httpStatus: null, latencyMs: null, body: null };
    }
  }
  return { ok: false, httpStatus: null, latencyMs: null, body: null };
}

async function probeConfiguredService(opts: {
  id: LocalServiceStatusItem["id"];
  label: string;
  defaultPort: number;
  url: string | null;
  configError: string | null;
  paths: string[];
  timeoutMs: number;
  checkedAt: string;
}): Promise<LocalServiceStatusItem> {
  if (opts.configError) {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: `http://127.0.0.1:${opts.defaultPort}`,
      status: "NOT_CONFIGURED",
      latencyMs: null,
      detail: opts.configError,
      checkedAt: opts.checkedAt,
    };
  }
  if (!opts.url) {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: `http://127.0.0.1:${opts.defaultPort}`,
      status: "NOT_CONFIGURED",
      latencyMs: null,
      detail: "Variável de ambiente não configurada para este serviço loopback.",
      checkedAt: opts.checkedAt,
    };
  }

  const probe = await probeHttpPaths(opts.url, opts.paths, Math.min(opts.timeoutMs, 1200));
  if (probe.ok) {
    const isDegraded = probe.body?.redis === "degraded";
    return {
      id: opts.id,
      label: opts.label,
      endpoint: opts.url,
      status: isDegraded ? "DEGRADED" : "ONLINE",
      latencyMs: probe.latencyMs,
      detail: isDegraded ? "Serviço operacional com dependência degradada." : `Respondendo em ${opts.paths.join(" / ")}.`,
      checkedAt: opts.checkedAt,
    };
  }
  if (probe.httpStatus === null) {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: opts.url,
      status: "OFFLINE",
      latencyMs: null,
      detail: "Sem resposta TCP no endereço loopback configurado.",
      checkedAt: opts.checkedAt,
    };
  }
  return {
    id: opts.id,
    label: opts.label,
    endpoint: opts.url,
    status: probe.httpStatus >= 500 ? "UNAVAILABLE" : "DEGRADED",
    latencyMs: probe.latencyMs,
    detail: `Endpoint respondeu HTTP ${probe.httpStatus}.`,
    checkedAt: opts.checkedAt,
  };
}

export async function probeFivePortTopology(): Promise<LocalServiceStatusItem[]> {
  const cfg = getPlayerServerConfig();
  const checkedAt = new Date().toISOString();

  const playerSelf: LocalServiceStatusItem = {
    id: "player_frontend_http",
    label: "Player Frontend (Terminal 3)",
    endpoint: "http://127.0.0.1:3002",
    status: "ONLINE",
    latencyMs: 0,
    detail: "Aplicação de participante ativa neste processo loopback.",
    checkedAt,
  };

  const [pam, fc, engine, simReport, payments] = await Promise.all([
    probeConfiguredService({
      id: "pam_http",
      label: "PAM / Back-Office (Terminal 3)",
      defaultPort: 3000,
      url: cfg.pamConfigError ? null : cfg.pamBaseUrl,
      configError: cfg.pamConfigError,
      paths: ["/login"],
      timeoutMs: cfg.timeoutMs,
      checkedAt,
    }),
    probeConfiguredService({
      id: "financial_core_http",
      label: "Financial Core (Terminal 1 · FCRED)",
      defaultPort: 8080,
      url: cfg.financialCoreConfigError ? null : cfg.financialCoreBaseUrl,
      configError: cfg.financialCoreConfigError,
      paths: ["/readyz", "/healthz"],
      timeoutMs: cfg.timeoutMs,
      checkedAt,
    }),
    probeConfiguredService({
      id: "game_engine_http",
      label: "Game Engine & RNG (Terminal 2)",
      defaultPort: 8081,
      url: cfg.gameEngine.url,
      configError: cfg.gameEngine.configError,
      paths: ["/readyz", "/healthz"],
      timeoutMs: cfg.timeoutMs,
      checkedAt,
    }),
    probeConfiguredService({
      id: "sim_report_http",
      label: "Simulation Report Service (Terminal 2)",
      defaultPort: 8181,
      url: cfg.simReport.url,
      configError: cfg.simReport.configError,
      paths: ["/readyz", "/healthz"],
      timeoutMs: cfg.timeoutMs,
      checkedAt,
    }),
    probeConfiguredService({
      id: "payment_simulator_http",
      label: "Payment Simulator (Terminal 4)",
      defaultPort: 8082,
      url: cfg.paymentSimulator.url,
      configError: cfg.paymentSimulator.configError,
      paths: ["/health"],
      timeoutMs: cfg.timeoutMs,
      checkedAt,
    }),
  ]);

  return [pam, playerSelf, fc, engine, simReport, payments];
}
