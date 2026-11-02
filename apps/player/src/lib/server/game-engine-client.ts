import "server-only";
import {
  DOCUMENTED_MODEL_FIXTURES,
  DOCUMENTED_VERIFICATIONS,
  MODEL_CATEGORY_MAP,
  MODEL_DOC_SUMMARY,
} from "./catalog-fixtures";
import { getPlayerServerConfig } from "./config";
import {
  GameEngineModelsListResponseSchema,
  type CatalogModelView,
  type CatalogResponsePayload,
  type EngineAvailability,
  type GameEngineModel,
} from "./game-engine-contracts";

function enrichModel(
  model: GameEngineModel,
  availability: EngineAvailability,
  authoritative: boolean,
): CatalogModelView {
  return {
    model,
    category: MODEL_CATEGORY_MAP[model.id] ?? "dice",
    authoritative,
    dataOrigin: authoritative ? "LIVE_GAME_ENGINE" : "DOCUMENTED_FIXTURE",
    availability,
    documentationSummary: MODEL_DOC_SUMMARY[model.id] ?? model.description,
    verificationHistory: DOCUMENTED_VERIFICATIONS[model.id] ?? [],
  };
}

export async function getExperimentalCatalog(): Promise<CatalogResponsePayload> {
  const cfg = getPlayerServerConfig();
  const checkedAt = new Date().toISOString();

  if (cfg.gameEngine.configError || !cfg.gameEngine.url) {
    return {
      currency: "FCRED",
      engineStatus: "NOT_CONFIGURED",
      engineEndpoint: "http://127.0.0.1:8081 (não configurado)",
      detail:
        cfg.gameEngine.configError ??
        "GAME_ENGINE_BASE_URL não configurada neste terminal. Exibindo apenas fichas documentadas (sem RNG autoritativo).",
      checkedAt,
      models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, "NOT_CONFIGURED", false)),
    };
  }

  try {
    const res = await fetch(`${cfg.gameEngine.url}/v1/models`, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });

    if (!res.ok) {
      return {
        currency: "FCRED",
        engineStatus: "UNAVAILABLE",
        engineEndpoint: cfg.gameEngine.url,
        detail: `Game Engine respondeu HTTP ${res.status} em /v1/models. Exibindo referência documentada.`,
        checkedAt,
        models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, "UNAVAILABLE", false)),
      };
    }

    const raw = await res.json();
    const parsed = GameEngineModelsListResponseSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        currency: "FCRED",
        engineStatus: "INVALID_RESPONSE",
        engineEndpoint: cfg.gameEngine.url,
        detail: "Payload de /v1/models falhou na validação de contrato Zod.",
        checkedAt,
        models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, "INVALID_RESPONSE", false)),
      };
    }

    return {
      currency: "FCRED",
      engineStatus: "LIVE_GAME_ENGINE",
      engineEndpoint: cfg.gameEngine.url,
      detail: "Metadados oficiais carregados diretamente do Game Engine em tempo real.",
      checkedAt,
      models: parsed.data.models.map((m) => enrichModel(m, "LIVE_GAME_ENGINE", true)),
    };
  } catch {
    return {
      currency: "FCRED",
      engineStatus: "UNAVAILABLE",
      engineEndpoint: cfg.gameEngine.url,
      detail: "Game Engine indisponível em loopback. Exibindo apenas fichas documentadas sem execução de rodadas.",
      checkedAt,
      models: DOCUMENTED_MODEL_FIXTURES.map((m) => enrichModel(m, "UNAVAILABLE", false)),
    };
  }
}

export async function getCatalogModelById(modelId: string): Promise<{
  catalog: CatalogResponsePayload;
  entry: CatalogModelView | null;
}> {
  const catalog = await getExperimentalCatalog();
  const entry = catalog.models.find((item) => item.model.id === modelId) ?? null;
  return { catalog, entry };
}
