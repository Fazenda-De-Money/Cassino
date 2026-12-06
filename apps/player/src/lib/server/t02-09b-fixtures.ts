import "server-only";
import type { GameEngineModel } from "./game-engine-contracts";
import { DOCUMENTED_MODEL_FIXTURES } from "./catalog-fixtures";
import type {
  ModelDistributionResponse,
  PlayerRoundView,
  PublicModelView,
  SimulationModelResult,
  SimulationReport,
} from "./t02-contracts";

const CERTIFICATION_DISCLAIMER =
  "AVISO: Aprovação em testes estatísticos (qui-quadrado, IC, desvio de distribuição, CVaR/ETL) detecta desvios óbvios de implementação, mas NÃO equivale à certificação formal de segurança criptográfica do RNG.";

const SHARED_LIMITATIONS = [
  "Simulações Python (sim/) usam NumPy PCG64 determinístico (seed=20260402) para auditoria matemática e NÃO exercitam crypto/rand diretamente.",
  "A mediana é 0.0 quando a frequência de acerto <= 50%.",
  "Testes qui-quadrado operam com alpha = 0.01 / 0.05; oscilações dentro da cauda aleatória são esperadas.",
];

export const DOCUMENTED_09B_SIMULATION_EXPERIMENTS = [
  { experiment_id: "fixture-09b-100k", sampleSize: 100_000, label: "100k amostras (PCG64)" },
  { experiment_id: "fixture-09b-1m", sampleSize: 1_000_000, label: "1M amostras (PCG64)" },
  { experiment_id: "fixture-09b", sampleSize: 10_000_000, label: "10M amostras (PCG64)" },
] as const;

type ProgressionTier = {
  sampleSize: number;
  observedRtp: number;
  zScore: number;
  observedStd: number;
  pValue: number;
  tvd: number;
  cochranGrouped: boolean;
};

interface ModelFixtureStatSeed {
  modelId: "coinflip" | "dice" | "roulette_eu" | "slots_3x1";
  mode: string;
  theoreticalRtp: number;
  quantiles: SimulationModelResult["quantiles"];
  tailRisk: SimulationModelResult["tail_risk"];
  df: number;
  tiers: Record<"fixture-09b-100k" | "fixture-09b-1m" | "fixture-09b", ProgressionTier>;
  cdfMultipliers: Array<{ multiplier: number; prob: number }>;
}

const STAT_SEEDS: ModelFixtureStatSeed[] = [
  {
    modelId: "coinflip",
    mode: "STANDARD(choice=CARA)",
    theoreticalRtp: 0.98,
    quantiles: { p05: 0, p50: 0, p95: 1.96, p99: 1.96, p99_9: 1.96 },
    tailRisk: { cvar_top_1pct: 1.96, cvar_top_0_1pct: 1.96, etl_40x: 0, max_observed_multiplier: 1.96 },
    df: 1,
    tiers: {
      "fixture-09b-100k": { sampleSize: 100_000, observedRtp: 0.973944, zScore: -1.954, observedStd: 0.98, pValue: 0.0507, tvd: 0.00309, cochranGrouped: false },
      "fixture-09b-1m": { sampleSize: 1_000_000, observedRtp: 0.979447, zScore: -0.564, observedStd: 0.98, pValue: 0.5728, tvd: 0.000282, cochranGrouped: false },
      "fixture-09b": { sampleSize: 10_000_000, observedRtp: 0.97976, zScore: -0.775, observedStd: 0.98, pValue: 0.4385, tvd: 0.000123, cochranGrouped: false },
    },
    cdfMultipliers: [
      { multiplier: 0, prob: 0.5001224 },
      { multiplier: 1.96, prob: 0.4998776 },
    ],
  },
  {
    modelId: "dice",
    mode: "EXACT(target=6)",
    theoreticalRtp: 0.96,
    quantiles: { p05: 0, p50: 0, p95: 5.76, p99: 5.76, p99_9: 5.76 },
    tailRisk: { cvar_top_1pct: 5.76, cvar_top_0_1pct: 5.76, etl_40x: 0, max_observed_multiplier: 5.76 },
    df: 5,
    tiers: {
      "fixture-09b-100k": { sampleSize: 100_000, observedRtp: 0.96192, zScore: 0.283, observedStd: 2.1483, pValue: 0.6091, tvd: 0.00225, cochranGrouped: false },
      "fixture-09b-1m": { sampleSize: 1_000_000, observedRtp: 0.960146, zScore: 0.068, observedStd: 2.1468, pValue: 0.3862, tvd: 0.000798, cochranGrouped: false },
      "fixture-09b": { sampleSize: 10_000_000, observedRtp: 0.959288, zScore: -1.048, observedStd: 2.146, pValue: 0.6242, tvd: 0.000253, cochranGrouped: false },
    },
    cdfMultipliers: [
      { multiplier: 0, prob: 0.833457 },
      { multiplier: 5.76, prob: 0.166543 },
    ],
  },
  {
    modelId: "roulette_eu",
    mode: "STRAIGHT(number=17)",
    theoreticalRtp: 36 / 37,
    quantiles: { p05: 0, p50: 0, p95: 0, p99: 36.0, p99_9: 36.0 },
    tailRisk: { cvar_top_1pct: 36.0, cvar_top_0_1pct: 36.0, etl_40x: 0, max_observed_multiplier: 36.0 },
    df: 36,
    tiers: {
      "fixture-09b-100k": { sampleSize: 100_000, observedRtp: 0.96552, zScore: -0.404, observedStd: 5.8161, pValue: 0.6825, tvd: 0.007114, cochranGrouped: false },
      "fixture-09b-1m": { sampleSize: 1_000_000, observedRtp: 0.971928, zScore: -0.179, observedStd: 5.8348, pValue: 0.1555, tvd: 0.002617, cochranGrouped: false },
      "fixture-09b": { sampleSize: 10_000_000, observedRtp: 0.971568, zScore: -0.761, observedStd: 5.8337, pValue: 0.0405, tvd: 0.000868, cochranGrouped: false },
    },
    cdfMultipliers: [
      { multiplier: 0, prob: 0.973012 },
      { multiplier: 36.0, prob: 0.026988 },
    ],
  },
  {
    modelId: "slots_3x1",
    mode: "STANDARD",
    theoreticalRtp: 0.958229,
    quantiles: { p05: 0, p50: 0, p95: 4.0, p99: 10.0, p99_9: 50.0 },
    tailRisk: { cvar_top_1pct: 21.9251, cvar_top_0_1pct: 86.065, etl_40x: 0.092435, max_observed_multiplier: 800.0 },
    df: 8,
    tiers: {
      "fixture-09b-100k": { sampleSize: 100_000, observedRtp: 0.966965, zScore: 0.525, observedStd: 5.2907, pValue: 0.9737, tvd: 0.000455, cochranGrouped: true },
      "fixture-09b-1m": { sampleSize: 1_000_000, observedRtp: 0.964539, zScore: 1.198, observedStd: 5.4249, pValue: 0.5047, tvd: 0.000648, cochranGrouped: false },
      "fixture-09b": { sampleSize: 10_000_000, observedRtp: 0.959877, zScore: 0.99, observedStd: 5.3347, pValue: 0.15, tvd: 0.000153, cochranGrouped: false },
    },
    cdfMultipliers: [
      { multiplier: 0, prob: 0.8738 },
      { multiplier: 4, prob: 0.0951 },
      { multiplier: 10, prob: 0.0258 },
      { multiplier: 50, prob: 0.0044 },
      { multiplier: 800, prob: 0.0009 },
    ],
  },
];

export function buildDocumentedSimulationReport(
  experimentId: "fixture-09b-100k" | "fixture-09b-1m" | "fixture-09b" = "fixture-09b",
): SimulationReport {
  const results: SimulationModelResult[] = STAT_SEEDS.map((seed) => {
    const tier = seed.tiers[experimentId];
    let cumulative = 0;
    const empiricalCdf = seed.cdfMultipliers.map((pt, idx) => {
      cumulative = idx === seed.cdfMultipliers.length - 1 ? 1.0 : Math.min(1, Number((cumulative + pt.prob).toFixed(7)));
      return {
        multiplier: pt.multiplier,
        count: Math.round(pt.prob * tier.sampleSize),
        prob: pt.prob,
        cumulative_prob: cumulative,
      };
    });
    return {
      model_id: seed.modelId,
      version: "v1.0.0",
      mode: seed.mode,
      sample_size: tier.sampleSize,
      theoretical_rtp: seed.theoreticalRtp,
      observed_rtp: tier.observedRtp,
      observed_variance: Number((tier.observedStd * tier.observedStd).toFixed(6)),
      observed_std: tier.observedStd,
      observed_median: 0.0,
      z_score: tier.zScore,
      tvd: tier.tvd,
      quantiles: seed.quantiles,
      empirical_cdf: empiricalCdf,
      tail_risk: seed.tailRisk,
      chisquare: {
        statistic: Number((seed.df * (1 - tier.pValue + 0.1)).toFixed(4)),
        p_value: tier.pValue,
        degrees_of_freedom: seed.df,
        cochran_grouped: tier.cochranGrouped,
        passed_alpha_0_01: tier.pValue >= 0.01,
      },
      analysis_limitations: SHARED_LIMITATIONS,
      certification_disclaimer: CERTIFICATION_DISCLAIMER,
    };
  });

  const perModel = results[0]?.sample_size ?? 10_000_000;
  return {
    run_metadata: {
      experiment_id: experimentId,
      generated_at_utc: "2026-12-03T22:12:43.992394+00:00",
      seed: 20260402,
      total_samples_processed: perModel * results.length,
      disclaimer: CERTIFICATION_DISCLAIMER,
    },
    results,
  };
}

const FIXTURE_PARAM_SCHEMAS: Record<string, PublicModelView["param_schema"]["fields"]> = {
  coinflip: [
    { name: "choice", type: "string", required: true, enum: ["CARA", "COROA"], description: "Face escolhida." },
  ],
  dice: [
    { name: "mode", type: "string", required: true, enum: ["EXACT", "HIGH", "LOW", "OVER_4"], description: "Modo de aposta D6." },
    { name: "target", type: "integer", required: false, minimum: 1, maximum: 6, description: "Face alvo para EXACT." },
  ],
  roulette_eu: [
    { name: "bet_type", type: "string", required: true, enum: ["STRAIGHT", "RED", "BLACK", "EVEN", "ODD"], description: "Cobertura na roleta europeia." },
    { name: "number", type: "integer", required: false, minimum: 0, maximum: 36, description: "Número único (0..36) para STRAIGHT." },
  ],
  slots_3x1: [
    { name: "mode", type: "string", required: true, enum: ["STANDARD"], description: "Configuração fixa 3x1 sobre tiras 32 paradas." },
  ],
  plinko: [
    { name: "mode", type: "string", required: true, enum: ["LOW", "MEDIUM", "HIGH"], description: "Perfil de risco Plinko sobre 8 linhas de pinos." },
  ],
  limbo: [
    { name: "mode", type: "string", required: true, enum: ["TARGET_2X", "TARGET_4X", "TARGET_10X", "TARGET_25X", "TARGET_100X"], description: "Multiplicador-alvo discreto (x100)." },
  ],
};

export function adaptFixtureModelToPublicView(model: GameEngineModel): PublicModelView {
  const rendererKind =
    model.id === "coinflip"
      ? "coin_toss"
      : model.id === "dice"
        ? "dice_table"
        : model.id === "roulette_eu"
          ? "roulette_wheel"
          : model.id === "plinko"
            ? "plinko_8"
            : model.id === "limbo"
              ? "limbo_target"
              : "slots_reels";
  return {
    model_id: model.id,
    version: model.version,
    name: model.name,
    description: model.description,
    spec_digest: model.spec_digest,
    default_mode: model.default_mode,
    declared_distribution: {
      summary: model.distribution_summary,
      outcome_space_size: model.outcome_space_size,
      partitions_space: true,
      paytable_sum_rational: "1",
    },
    possible_outcomes: model.paytable.map((entry) => ({
      ...entry,
      probability: Number((entry.probability_num / entry.probability_den).toFixed(6)),
      multiplier: Number((entry.multiplier_num / entry.multiplier_den).toFixed(4)),
    })),
    modes: model.modes.map((m) => ({
      ...m,
      expected_value_per_unit: m.theoretical_rtp,
      net_ev_per_unit: Number((m.theoretical_rtp - 1).toFixed(6)),
    })),
    param_schema: { allow_unknown_keys: false, fields: FIXTURE_PARAM_SCHEMAS[model.id] ?? [] },
    render_hints: {
      renderer_kind: rendererKind,
      experimental_only: true,
      currency: "FCRED",
      animation_hints: { outcome_space_size: model.outcome_space_size },
    },
    experimental_only: true,
  };
}

export function buildDocumentedDistributionFixture(modelId: string): ModelDistributionResponse | null {
  const found = DOCUMENTED_MODEL_FIXTURES.find((m) => m.id === modelId);
  if (!found) return null;
  const view = adaptFixtureModelToPublicView(found);
  const sorted = [...view.possible_outcomes].sort(
    (a, b) => (a.multiplier ?? 0) - (b.multiplier ?? 0),
  );
  let acc = 0;
  const paytableCdf = sorted.map((item) => {
    const p = item.probability ?? item.probability_num / item.probability_den;
    acc = Math.min(1, Number((acc + p).toFixed(6)));
    return {
      multiplier: item.multiplier ?? item.multiplier_num / item.multiplier_den,
      probability: p,
      cumulative_prob: acc,
    };
  });
  return {
    model_id: view.model_id,
    version: view.version,
    spec_digest: view.spec_digest,
    declared_distribution: view.declared_distribution,
    possible_outcomes: view.possible_outcomes,
    modes: view.modes,
    paytable_cdf: paytableCdf,
  };
}

export const DOCUMENTED_ROUND_FIXTURES: Record<string, PlayerRoundView> = {
  "fixture-round-001": {
    round_id: "fixture-round-001",
    session_id: "sess_synthetic_001",
    player_id: "synthetic-player-001",
    model_id: "coinflip",
    model_version: "v1.0.0",
    model_spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    state: "SETTLED",
    stake: 500,
    payout: 980,
    bet_params: { choice: "CARA" },
    server_seed_hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    client_seed: "synthetic-client-seed",
    nonce: 1,
    outcome: {
      model_id: "coinflip",
      model_version: "v1.0.0",
      spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      mode: "STANDARD",
      label: "WIN_MATCH",
      value: "CARA",
      won: true,
      multiplier_num: 196,
      multiplier_den: 100,
      draws: [{ index: 0, bound: 2, value: 0, cursor: 0, chunk_index: 0, rejections: 0 }],
    },
    outcome_integrity_hash: "0000000000000000000000000000000000000000000000000000000000000000",
    created_at_utc: "2026-12-03T00:00:00Z",
    updated_at_utc: "2026-12-03T00:00:01Z",
  },
};
