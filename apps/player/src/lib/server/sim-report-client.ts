import "server-only";
import { getPlayerServerConfig } from "./config";
import {
  buildDocumentedDistributionFixture,
  buildDocumentedSimulationReport,
  DOCUMENTED_09B_SIMULATION_EXPERIMENTS,
} from "./t02-09b-fixtures";
import {
  IndependentVerificationReportSchema,
  ModelDistributionResponseSchema,
  sanitizePlayerRoundView,
  SimulationReportSchema,
  SimulationsListResponseSchema,
  type DataProvenance,
  type IndependentVerificationReport,
  type IndependentVerificationRequest,
  type ModelDistributionResponse,
  type PlayerRoundView,
  type SimulationReport,
} from "./t02-contracts";

export type RemoteSimStatus = "LIVE_SERVICE" | "NOT_CONFIGURED" | "UNAVAILABLE" | "INVALID_RESPONSE";
export type StudioDataSourceHeader = "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";

/** Resolve a taxonomia oficial X-Core-Zero-Data-Source (07B T2) com fallback seguro. */
export function resolveStudioDataSource(
  header: string | null | undefined,
  fallback: StudioDataSourceHeader,
): StudioDataSourceHeader {
  const normalized = header?.trim().toUpperCase();
  if (normalized === "LIVE_READ_ONLY" || normalized === "SYNTHETIC_FIXTURE" || normalized === "UNAVAILABLE") {
    return normalized;
  }
  return fallback;
}

type FixtureId = (typeof DOCUMENTED_09B_SIMULATION_EXPERIMENTS)[number]["experiment_id"];
const FIXTURE_IDS = new Set<string>(DOCUMENTED_09B_SIMULATION_EXPERIMENTS.map((item) => item.experiment_id));

export async function listSimulations() {
  const cfg = getPlayerServerConfig();
  const checkedAt = new Date().toISOString();

  if (cfg.simReport.url) {
    try {
      const res = await fetch(`${cfg.simReport.url}/v1/simulations`, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        const parsed = SimulationsListResponseSchema.safeParse(await res.json());
        if (parsed.success) {
          return {
            dataOrigin: "LIVE_SERVICE" as DataProvenance,
            studioDataSource: resolveStudioDataSource(res.headers.get("x-core-zero-data-source"), "LIVE_READ_ONLY"),
            serviceStatus: "LIVE_SERVICE" as RemoteSimStatus,
            endpoint: cfg.simReport.url,
            detail: "Lista oficial de experimentos obtida do Simulation Report Service (8181).",
            checkedAt,
            experiments: parsed.data.experiments,
          };
        }
      }
    } catch {
      // Fallback honesto abaixo quando :8181 está offline
    }
  }

  return {
    dataOrigin: "DOCUMENTED_FIXTURE" as DataProvenance,
    studioDataSource: (cfg.simReport.url ? "UNAVAILABLE" : "SYNTHETIC_FIXTURE") as StudioDataSourceHeader,
    serviceStatus: (cfg.simReport.url ? "UNAVAILABLE" : "NOT_CONFIGURED") as RemoteSimStatus,
    endpoint: cfg.simReport.url ?? "http://127.0.0.1:8181",
    detail:
      "Simulation Report Service indisponível ou não configurado; exibindo experimentos documentados da Missão 09B (PCG64, NÃO RNG ao vivo).",
    checkedAt,
    experiments: DOCUMENTED_09B_SIMULATION_EXPERIMENTS.map((item) => ({
      experiment_id: item.experiment_id,
      generated_at_utc: "2026-12-03T22:12:43.992394+00:00",
      total_samples_processed: item.sampleSize * 4,
      models: ["coinflip", "dice", "roulette_eu", "slots_3x1"],
    })),
  };
}

export async function getSimulationReport(experimentId: string): Promise<{
  dataOrigin: DataProvenance;
  studioDataSource: StudioDataSourceHeader;
  serviceStatus: RemoteSimStatus;
  endpoint: string;
  detail: string;
  checkedAt: string;
  report: SimulationReport | null;
}> {
  const cfg = getPlayerServerConfig();
  const checkedAt = new Date().toISOString();

  if (cfg.simReport.url) {
    try {
      const res = await fetch(`${cfg.simReport.url}/v1/simulations/${encodeURIComponent(experimentId)}`, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.status === 404) {
        return {
          dataOrigin: "LIVE_SERVICE",
          studioDataSource: resolveStudioDataSource(res.headers.get("x-core-zero-data-source"), "UNAVAILABLE"),
          serviceStatus: "LIVE_SERVICE",
          endpoint: cfg.simReport.url,
          detail: `Experimento '${experimentId}' não encontrado em :8181.`,
          checkedAt,
          report: null,
        };
      }
      if (res.ok) {
        const parsed = SimulationReportSchema.safeParse(await res.json());
        if (parsed.success) {
          return {
            dataOrigin: "LIVE_SERVICE",
            studioDataSource: resolveStudioDataSource(res.headers.get("x-core-zero-data-source"), "LIVE_READ_ONLY"),
            serviceStatus: "LIVE_SERVICE",
            endpoint: cfg.simReport.url,
            detail: "Relatório oficial obtido do Simulation Report Service.",
            checkedAt,
            report: parsed.data,
          };
        }
      }
    } catch {
      // Continua para fallback documentado somente se experimentId existir na fixture
    }
  }

  if (FIXTURE_IDS.has(experimentId)) {
    return {
      dataOrigin: "DOCUMENTED_FIXTURE",
      studioDataSource: cfg.simReport.url ? "UNAVAILABLE" : "SYNTHETIC_FIXTURE",
      serviceStatus: cfg.simReport.url ? "UNAVAILABLE" : "NOT_CONFIGURED",
      endpoint: cfg.simReport.url ?? "http://127.0.0.1:8181",
      detail: "Exibindo referência estatística documentada 09B (PCG64 offline).",
      checkedAt,
      report: buildDocumentedSimulationReport(experimentId as FixtureId),
    };
  }

  return {
    dataOrigin: "DOCUMENTED_FIXTURE",
    studioDataSource: "UNAVAILABLE",
    serviceStatus: cfg.simReport.url ? "UNAVAILABLE" : "NOT_CONFIGURED",
    endpoint: cfg.simReport.url ?? "http://127.0.0.1:8181",
    detail: `Experimento '${experimentId}' indisponível.`,
    checkedAt,
    report: null,
  };
}

export function serializeReportExport(
  report: SimulationReport,
  format: "json" | "csv" | "jsonl",
  dataOrigin: DataProvenance,
): { body: string; contentType: string; filename: string } {
  const id = report.run_metadata.experiment_id.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (format === "json") {
    return {
      body: JSON.stringify({ data_origin: dataOrigin, ...report }, null, 2),
      contentType: "application/json; charset=utf-8",
      filename: `${id}.json`,
    };
  }
  if (format === "jsonl") {
    const lines = report.results.map((r) => JSON.stringify({ experiment_id: id, data_origin: dataOrigin, ...r }));
    return {
      body: lines.join("\n") + "\n",
      contentType: "application/x-ndjson; charset=utf-8",
      filename: `${id}.jsonl`,
    };
  }
  const header = [
    "experiment_id",
    "data_origin",
    "model_id",
    "version",
    "mode",
    "sample_size",
    "theoretical_rtp",
    "observed_rtp",
    "p95",
    "p99",
    "p99_9",
    "cvar_top_1pct",
    "cvar_top_0_1pct",
    "etl_40x",
    "chi2_p_value",
  ].join(",");
  const rows = report.results.map((r) =>
    [
      id,
      dataOrigin,
      r.model_id,
      r.version,
      `"${r.mode.replace(/"/g, '""')}"`,
      r.sample_size,
      r.theoretical_rtp,
      r.observed_rtp,
      r.quantiles.p95,
      r.quantiles.p99,
      r.quantiles.p99_9,
      r.tail_risk.cvar_top_1pct,
      r.tail_risk.cvar_top_0_1pct,
      r.tail_risk.etl_40x,
      r.chisquare.p_value,
    ].join(","),
  );
  return {
    body: [header, ...rows].join("\n") + "\n",
    contentType: "text/csv; charset=utf-8",
    filename: `${id}.csv`,
  };
}

export async function exportSimulationReport(experimentId: string, format: "json" | "csv" | "jsonl") {
  const cfg = getPlayerServerConfig();
  if (cfg.simReport.url) {
    try {
      const res = await fetch(
        `${cfg.simReport.url}/v1/simulations/${encodeURIComponent(experimentId)}/export?format=${format}`,
        { method: "GET", cache: "no-store", signal: AbortSignal.timeout(cfg.timeoutMs) },
      );
      if (res.ok) {
        const body = await res.text();
        const contentType =
          format === "csv"
            ? "text/csv; charset=utf-8"
            : format === "jsonl"
              ? "application/x-ndjson; charset=utf-8"
              : "application/json; charset=utf-8";
        return { ok: true as const, dataOrigin: "LIVE_SERVICE" as DataProvenance, body, contentType, filename: `${experimentId}.${format}` };
      }
    } catch {
      // Fallback para exportação da fixture se existir
    }
  }
  const fallback = await getSimulationReport(experimentId);
  if (!fallback.report) {
    return { ok: false as const, status: 404, message: `Experimento '${experimentId}' não encontrado.` };
  }
  return {
    ok: true as const,
    dataOrigin: fallback.dataOrigin,
    ...serializeReportExport(fallback.report, format, fallback.dataOrigin),
  };
}

export async function getModelDistribution(modelId: string): Promise<{
  dataOrigin: DataProvenance;
  studioDataSource: StudioDataSourceHeader;
  serviceStatus: RemoteSimStatus;
  detail: string;
  distribution: ModelDistributionResponse | null;
}> {
  const cfg = getPlayerServerConfig();
  if (cfg.simReport.url) {
    try {
      const res = await fetch(`${cfg.simReport.url}/v1/models/${encodeURIComponent(modelId)}/distribution`, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        const parsed = ModelDistributionResponseSchema.safeParse(await res.json());
        if (parsed.success) {
          return {
            dataOrigin: "LIVE_SERVICE",
            studioDataSource: resolveStudioDataSource(res.headers.get("x-core-zero-data-source"), "LIVE_READ_ONLY"),
            serviceStatus: "LIVE_SERVICE",
            detail: "Distribuição analítica e CDF teórica carregadas de :8181.",
            distribution: parsed.data,
          };
        }
      }
    } catch {
      // Fallback documentado
    }
  }
  const fixture = buildDocumentedDistributionFixture(modelId);
  return {
    dataOrigin: "DOCUMENTED_FIXTURE",
    studioDataSource: cfg.simReport.url ? "UNAVAILABLE" : fixture ? "SYNTHETIC_FIXTURE" : "UNAVAILABLE",
    serviceStatus: cfg.simReport.url ? "UNAVAILABLE" : "NOT_CONFIGURED",
    detail: fixture
      ? "Simulation Report Service offline; exibindo distribuição teórica documentada do modelo."
      : `Modelo '${modelId}' não encontrado.`,
    distribution: fixture,
  };
}

export async function verifyRoundIndependently(payload: IndependentVerificationRequest): Promise<
  | { ok: true; dataOrigin: "LIVE_SERVICE"; studioDataSource: StudioDataSourceHeader; report: IndependentVerificationReport }
  | { ok: false; status: number; code: string; studioDataSource: "UNAVAILABLE"; message: string }
> {
  const cfg = getPlayerServerConfig();
  if (!cfg.simReport.url) {
    return {
      ok: false,
      status: 503,
      code: "SIM_REPORT_UNAVAILABLE",
      studioDataSource: "UNAVAILABLE",
      message: "SIM_REPORT_BASE_URL não configurada (127.0.0.1:8181). Verificação matemática independente exige serviço ativo.",
    };
  }
  try {
    const res = await fetch(`${cfg.simReport.url}/v1/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    const raw = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 400 ? 400 : 502,
        code: "VERIFY_REJECTED",
        studioDataSource: "UNAVAILABLE",
        message: (raw as { error?: { message?: string } } | null)?.error?.message ?? `Serviço de verificação retornou HTTP ${res.status}.`,
      };
    }
    const parsed = IndependentVerificationReportSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, status: 502, code: "VERIFY_INVALID_RESPONSE", studioDataSource: "UNAVAILABLE", message: "Resposta de /v1/verify fora do contrato 09B." };
    }
    return {
      ok: true,
      dataOrigin: "LIVE_SERVICE",
      studioDataSource: resolveStudioDataSource(res.headers.get("x-core-zero-data-source"), "LIVE_READ_ONLY"),
      report: parsed.data,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "SIM_REPORT_OFFLINE",
      studioDataSource: "UNAVAILABLE",
      message: "Simulation Report Service (127.0.0.1:8181) offline. Não foi possível recomputar draws sem o verificador remoto.",
    };
  }
}

export async function fetchSanitizedPlayerRoundView(roundId: string): Promise<
  | { ok: true; round: PlayerRoundView }
  | { ok: false; status: number; code: string; message: string }
> {
  const cfg = getPlayerServerConfig();
  if (!cfg.gameEngine.url) {
    return {
      ok: false,
      status: 503,
      code: "GAME_ENGINE_UNAVAILABLE",
      message: "GAME_ENGINE_BASE_URL não configurada (127.0.0.1:8081). Visão de rodada ao vivo indisponível.",
    };
  }
  try {
    const res = await fetch(`${cfg.gameEngine.url}/v1/rounds/${encodeURIComponent(roundId)}/player-view`, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (res.status === 404) {
      return { ok: false, status: 404, code: "ROUND_NOT_FOUND", message: "Rodada não encontrada no Game Engine." };
    }
    if (!res.ok) {
      return { ok: false, status: 502, code: "GAME_ENGINE_ERROR", message: `Game Engine respondeu HTTP ${res.status}.` };
    }
    const raw = await res.json();
    const round = sanitizePlayerRoundView(raw);
    return { ok: true, round };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "GAME_ENGINE_OFFLINE",
      message: "Game Engine (127.0.0.1:8081) indisponível em loopback.",
    };
  }
}

export async function listAuthorizedFixtures(): Promise<{
  dataOrigin: "DOCUMENTED_FIXTURE";
  studioDataSource: "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
  serviceStatus: RemoteSimStatus;
  endpoint: string;
  fixtures: Array<Record<string, unknown>>;
  hashIntegrityDisclaimer?: string;
}> {
  const cfg = getPlayerServerConfig();
  if (cfg.simReport.url) {
    try {
      const res = await fetch(`${cfg.simReport.url}/v1/fixtures`, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.ok) {
        const body = (await res.json()) as {
          fixtures?: Array<Record<string, unknown>>;
          hash_integrity_disclaimer?: string;
        };
        const headerVal = res.headers.get("x-core-zero-data-source")?.trim().toUpperCase();
        return {
          dataOrigin: "DOCUMENTED_FIXTURE",
          studioDataSource: headerVal === "UNAVAILABLE" ? "UNAVAILABLE" : "SYNTHETIC_FIXTURE",
          serviceStatus: "LIVE_SERVICE",
          endpoint: cfg.simReport.url,
          fixtures: Array.isArray(body.fixtures) ? body.fixtures : [],
          hashIntegrityDisclaimer: body.hash_integrity_disclaimer,
        };
      }
    } catch {
      // Fallback fail-closed abaixo quando :8181 está offline
    }
  }
  return {
    dataOrigin: "DOCUMENTED_FIXTURE",
    studioDataSource: "UNAVAILABLE",
    serviceStatus: cfg.simReport.url ? "UNAVAILABLE" : "NOT_CONFIGURED",
    endpoint: cfg.simReport.url ?? "http://127.0.0.1:8181",
    fixtures: [],
  };
}
