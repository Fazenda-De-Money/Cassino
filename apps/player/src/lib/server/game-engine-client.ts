import "server-only";
import {
  DOCUMENTED_MODEL_FIXTURES,
  DOCUMENTED_VERIFICATIONS,
  MODEL_CATEGORY_MAP,
  MODEL_DOC_SUMMARY,
} from "./catalog-fixtures";
import { getPlayerServerConfig } from "./config";
import { adaptFixtureModelToPublicView } from "./t02-09b-fixtures";
import { PublicModelCatalogSchema, type PublicModelView } from "./t02-contracts";
import {
  GameEngineModelsListResponseSchema,
  type CatalogModelView,
  type CatalogResponsePayload,
  type EngineAvailability,
  type GameEngineModel,
} from "./game-engine-contracts";

function publicViewToEngineModel(v: PublicModelView): GameEngineModel {
  return {
    id: v.model_id,
    version: v.version,
    name: v.name,
    description: v.description,
    outcome_space_size: v.declared_distribution.outcome_space_size,
    distribution_summary: v.declared_distribution.summary,
    paytable: v.possible_outcomes.map((p) => ({
      rule_id: p.rule_id,
      description: p.description,
      probability_num: p.probability_num,
      probability_den: p.probability_den,
      multiplier_num: p.multiplier_num,
      multiplier_den: p.multiplier_den,
    })),
    modes: v.modes.map((m) => ({
      mode: m.mode,
      theoretical_rtp: m.theoretical_rtp,
      house_edge: m.house_edge,
      variance: m.variance,
      std_dev: m.std_dev,
      hit_frequency: m.hit_frequency,
    })),
    default_mode: v.default_mode,
    spec_digest: v.spec_digest,
  };
}

function enrichModel(
  model: GameEngineModel,
  availability: EngineAvailability,
  authoritative: boolean,
  dataOrigin: CatalogModelView["dataOrigin"] = authoritative ? "LIVE_GAME_ENGINE" : "DOCUMENTED_FIXTURE",
  publicView?: PublicModelView,
): CatalogModelView {
  const derived = publicView ?? adaptFixtureModelToPublicView(model);
  return {
    model,
    category: MODEL_CATEGORY_MAP[model.id] ?? "dice",
    authoritative,
    dataOrigin,
    availability,
    documentationSummary: MODEL_DOC_SUMMARY[model.id] ?? model.description,
    verificationHistory: DOCUMENTED_VERIFICATIONS[model.id] ?? [],
    renderHints: derived.render_hints,
    paramSchema: derived.param_schema,
    declaredDistribution: derived.declared_distribution,
  };
}

async function fetchCatalogFromEndpoint(
  baseUrl: string,
  timeoutMs: number,
  origin: "LIVE_GAME_ENGINE" | "LIVE_SIM_REPORT",
): Promise<
  | { ok: true; models: CatalogModelView[] }
  | { ok: false; status: "UNAVAILABLE" | "INVALID_RESPONSE"; detail: string }
> {
  try {
    const res = await fetch(`${baseUrl}/v1/models`, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { ok: false, status: "UNAVAILABLE", detail: `Serviço em ${baseUrl} respondeu HTTP ${res.status} em /v1/models.` };
    }
    const raw = await res.json();
    const parsed09B = PublicModelCatalogSchema.safeParse(raw);
    if (parsed09B.success) {
      return {
        ok: true,
        models: parsed09B.data.models.map((pv) =>
          enrichModel(publicViewToEngineModel(pv), "LIVE_GAME_ENGINE", true, origin, pv),
        ),
      };
    }
    const parsedLegacy = GameEngineModelsListResponseSchema.safeParse(raw);
    if (parsedLegacy.success) {
      return {
        ok: true,
        models: parsedLegacy.data.models.map((m) => enrichModel(m, "LIVE_GAME_ENGINE", true, origin)),
      };
    }
    return { ok: false, status: "INVALID_RESPONSE", detail: "Payload de /v1/models falhou na validação de contrato Zod." };
  } catch {
    return {
      ok: false,
      status: "UNAVAILABLE",
      detail: "Serviço indisponível em loopback. Exibindo apenas fichas documentadas sem execução de rodadas.",
    };
  }
}

export async function getExperimentalCatalog(): Promise<CatalogResponsePayload> {
  const cfg = getPlayerServerConfig();
  const checkedAt = new Date().toISOString();

  const primaryUrl = cfg.gameEngine.url ?? cfg.simReport.url;
  if (!primaryUrl) {
    return {
      currency: "FCRED",
      engineStatus: "NOT_CONFIGURED",
      engineEndpoint: "http://127.0.0.1:8081 (não configurado)",
      detail:
        cfg.gameEngine.configError ??
        cfg.simReport.configError ??
        "GAME_ENGINE_BASE_URL e SIM_REPORT_BASE_URL não configuradas. Exibindo apenas fichas documentadas (sem RNG autoritativo).",
      checkedAt,
      models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, "NOT_CONFIGURED", false)),
    };
  }

  if (cfg.gameEngine.url) {
    const engineRes = await fetchCatalogFromEndpoint(cfg.gameEngine.url, cfg.timeoutMs, "LIVE_GAME_ENGINE");
    if (engineRes.ok) {
      return {
        currency: "FCRED",
        engineStatus: "LIVE_GAME_ENGINE",
        engineEndpoint: cfg.gameEngine.url,
        detail: "Metadados oficiais carregados diretamente do Game Engine em tempo real.",
        checkedAt,
        models: engineRes.models,
      };
    }
    if (!cfg.simReport.url || engineRes.status === "INVALID_RESPONSE") {
      return {
        currency: "FCRED",
        engineStatus: engineRes.status,
        engineEndpoint: cfg.gameEngine.url,
        detail: engineRes.detail,
        checkedAt,
        models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, engineRes.status, false)),
      };
    }
  }

  const simUrl = cfg.simReport.url!;
  const simRes = await fetchCatalogFromEndpoint(simUrl, cfg.timeoutMs, "LIVE_SIM_REPORT");
  if (simRes.ok) {
    return {
      currency: "FCRED",
      engineStatus: "LIVE_GAME_ENGINE",
      engineEndpoint: simUrl,
      detail: "Metadados matemáticos oficiais carregados do Simulation Report Service (09B).",
      checkedAt,
      models: simRes.models,
    };
  }

  return {
    currency: "FCRED",
    engineStatus: simRes.status,
    engineEndpoint: simUrl,
    detail: simRes.detail,
    checkedAt,
    models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, simRes.status, false)),
  };
}

export async function getCatalogModelById(modelId: string): Promise<{
  catalog: CatalogResponsePayload;
  entry: CatalogModelView | null;
}> {
  const catalog = await getExperimentalCatalog();
  const entry = catalog.models.find((item) => item.model.id === modelId) ?? null;
  return { catalog, entry };
}
