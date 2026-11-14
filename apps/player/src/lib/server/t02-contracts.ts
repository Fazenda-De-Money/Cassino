import { z } from "zod";

export const DataProvenanceSchema = z.enum(["LIVE_SERVICE", "DOCUMENTED_FIXTURE"]);
export type DataProvenance = z.infer<typeof DataProvenanceSchema>;

export const RenderHintsSchema = z
  .object({
    renderer_kind: z.string().min(1),
    experimental_only: z.boolean(),
    currency: z.string().min(1),
    animation_hints: z.record(z.string(), z.unknown()).default({}),
  })
  .passthrough();

export const ParamSchemaFieldSchema = z
  .object({
    name: z.string().min(1),
    type: z.string().min(1),
    required: z.boolean(),
    enum: z.array(z.union([z.string(), z.number()])).optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    description: z.string().optional(),
  })
  .passthrough();

export const ParamSchemaSpecSchema = z
  .object({
    allow_unknown_keys: z.boolean().optional(),
    fields: z.array(ParamSchemaFieldSchema).default([]),
  })
  .passthrough();

export const DeclaredDistributionSchema = z
  .object({
    summary: z.string().min(1),
    outcome_space_size: z.number().int().positive(),
    atom_probability_rational: z.string().optional(),
    partitions_space: z.boolean().optional(),
    paytable_sum_rational: z.string().optional(),
  })
  .passthrough();

export const PossibleOutcomeSchema = z
  .object({
    rule_id: z.string().min(1),
    description: z.string().min(1),
    probability_num: z.number().int().nonnegative(),
    probability_den: z.number().int().positive(),
    probability: z.number().nonnegative().optional(),
    multiplier_num: z.number().int().nonnegative(),
    multiplier_den: z.number().int().positive(),
    multiplier: z.number().nonnegative().optional(),
  })
  .passthrough();

export const PublicModeAnalyticsSchema = z
  .object({
    mode: z.string().min(1),
    theoretical_rtp: z.number(),
    expected_value_per_unit: z.number().optional(),
    net_ev_per_unit: z.number().optional(),
    house_edge: z.number(),
    variance: z.number().nonnegative(),
    std_dev: z.number().nonnegative(),
    hit_frequency: z.number().min(0).max(1),
  })
  .passthrough();

export const PublicModelViewSchema = z
  .object({
    model_id: z.string().min(1),
    version: z.string().min(1),
    name: z.string().min(1),
    description: z.string().min(1),
    spec_digest: z.string().min(16),
    default_mode: z.string().min(1),
    declared_distribution: DeclaredDistributionSchema,
    possible_outcomes: z.array(PossibleOutcomeSchema).min(1),
    modes: z.array(PublicModeAnalyticsSchema).min(1),
    param_schema: ParamSchemaSpecSchema,
    render_hints: RenderHintsSchema,
    experimental_only: z.literal(true),
  })
  .passthrough();

export const PublicModelCatalogSchema = z.object({
  currency: z.literal("FCRED"),
  experimental_only: z.literal(true),
  models: z.array(PublicModelViewSchema).min(1),
});

export const TheoreticalCdfPointSchema = z.object({
  multiplier: z.number().nonnegative(),
  probability: z.number().min(0).max(1),
  cumulative_prob: z.number().min(0).max(1),
});

export const ModelDistributionResponseSchema = z
  .object({
    model_id: z.string().min(1),
    version: z.string().min(1),
    spec_digest: z.string().min(16),
    declared_distribution: DeclaredDistributionSchema,
    possible_outcomes: z.array(PossibleOutcomeSchema).min(1),
    modes: z.array(PublicModeAnalyticsSchema).min(1),
    paytable_cdf: z.array(TheoreticalCdfPointSchema).optional(),
  })
  .passthrough();

export const EmpiricalCdfPointSchema = z.object({
  multiplier: z.number().nonnegative(),
  count: z.number().int().nonnegative(),
  prob: z.number().min(0).max(1),
  cumulative_prob: z.number().min(0).max(1),
});

export const QuantilesSchema = z.object({
  p05: z.number(),
  p50: z.number(),
  p95: z.number(),
  p99: z.number(),
  p99_9: z.number(),
});

export const TailRiskSchema = z.object({
  cvar_top_1pct: z.number(),
  cvar_top_0_1pct: z.number(),
  etl_40x: z.number(),
  max_observed_multiplier: z.number(),
});

export const ChiSquareResultSchema = z.object({
  statistic: z.number().nonnegative(),
  p_value: z.number().min(0).max(1),
  degrees_of_freedom: z.number().int().nonnegative(),
  cochran_grouped: z.boolean(),
  passed_alpha_0_01: z.boolean(),
});

export const SimulationModelResultSchema = z
  .object({
    model_id: z.string().min(1),
    version: z.string().min(1),
    mode: z.string().min(1),
    sample_size: z.number().int().positive(),
    theoretical_rtp: z.number(),
    observed_rtp: z.number(),
    observed_variance: z.number().nonnegative(),
    observed_std: z.number().nonnegative(),
    observed_median: z.number().optional(),
    z_score: z.number().optional(),
    tvd: z.number().nonnegative().optional(),
    quantiles: QuantilesSchema,
    empirical_cdf: z.array(EmpiricalCdfPointSchema).min(1),
    tail_risk: TailRiskSchema,
    chisquare: ChiSquareResultSchema,
    analysis_limitations: z.array(z.string().min(1)).min(1),
    certification_disclaimer: z.string().min(1),
  })
  .passthrough();

export const SimulationRunMetadataSchema = z
  .object({
    experiment_id: z.string().min(1),
    generated_at_utc: z.string().min(1),
    seed: z.number().int(),
    total_samples_processed: z.number().int().positive(),
    disclaimer: z.string().min(1),
  })
  .passthrough();

export const SimulationReportSchema = z.object({
  run_metadata: SimulationRunMetadataSchema,
  results: z.array(SimulationModelResultSchema).min(1),
});

export const SimulationsListResponseSchema = z.object({
  experiments: z.array(
    z.object({
      experiment_id: z.string().min(1),
      generated_at_utc: z.string().min(1).optional(),
      total_samples_processed: z.number().int().positive().optional(),
      models: z.array(z.string()).optional(),
    }),
  ),
});

export const DrawRecordSchema = z.object({
  index: z.number().int().nonnegative(),
  bound: z.number().int().positive(),
  value: z.number().int().nonnegative(),
  cursor: z.number().int().nonnegative().optional(),
  chunk_index: z.number().int().nonnegative().optional(),
  rejections: z.number().int().nonnegative().optional(),
});

export const PlayerRoundOutcomeSchema = z
  .object({
    model_id: z.string().min(1),
    model_version: z.string().min(1),
    spec_digest: z.string().min(16),
    mode: z.string().min(1),
    label: z.string().min(1),
    value: z.union([z.string(), z.number()]),
    won: z.boolean(),
    multiplier_num: z.number().int().nonnegative(),
    multiplier_den: z.number().int().positive(),
    draws: z.array(DrawRecordSchema).default([]),
  })
  .passthrough();

export const PlayerRoundViewSchema = z
  .object({
    round_id: z.string().min(1),
    session_id: z.string().min(1),
    player_id: z.string().min(1),
    model_id: z.string().min(1),
    model_version: z.string().min(1),
    model_spec_digest: z.string().min(16),
    state: z.enum([
      "CREATED",
      "RESERVED",
      "OUTCOME_GENERATED",
      "SETTLED",
      "CANCELLED",
      "RECONCILIATION_REQUIRED",
    ]),
    stake: z.number().int().min(100),
    payout: z.number().int().nonnegative(),
    bet_params: z.record(z.string(), z.unknown()),
    server_seed_hash: z.string().optional(),
    client_seed: z.string().optional(),
    nonce: z.number().int().positive().optional(),
    outcome: PlayerRoundOutcomeSchema.optional(),
    outcome_integrity_hash: z.string().optional(),
    created_at_utc: z.string().min(1),
    updated_at_utc: z.string().min(1),
  })
  .strict();

export const IndependentVerificationRequestSchema = z.object({
  server_seed_hex: z.string().regex(/^[0-9a-fA-F]{32,128}$/),
  expected_server_seed_hash: z.string().regex(/^[0-9a-fA-F]{64}$/),
  client_seed: z.string().min(1).max(128),
  nonce: z.number().int().positive(),
  model_id: z.string().min(1),
  model_version: z.string().min(1),
  expected_spec_digest: z.string().min(16),
  stake: z.number().int().min(100),
  expected_outcome: z.union([z.string(), z.number(), z.record(z.string(), z.unknown())]),
  expected_payout: z.number().int().nonnegative(),
});

export const IndependentVerificationReportSchema = z
  .object({
    valid: z.boolean(),
    seed_commitment_match: z.boolean(),
    model_digest_match: z.boolean(),
    draws_match: z.boolean(),
    outcome_match: z.boolean(),
    payout_match: z.boolean(),
    error: z.string().optional(),
  })
  .strict();

const FORBIDDEN_ROUND_SECRET_KEYS = new Set([
  "server_seed",
  "server_seed_hex",
  "active_server_seed",
  "wal_token",
  "private_key",
  "hmac_secret",
]);

/**
 * Garante política STRIP_SECRETS do contrato T2 09B: remove qualquer campo
 * de semente secreta não revelada antes de validar ou enviar ao cliente.
 */
export function sanitizePlayerRoundView(raw: unknown): z.infer<typeof PlayerRoundViewSchema> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Payload de PlayerRoundView inválido.");
  }
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!FORBIDDEN_ROUND_SECRET_KEYS.has(key)) {
      copy[key] = value;
    }
  }
  return PlayerRoundViewSchema.parse(copy);
}

export function listForbiddenSecretKeys(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  return Object.keys(raw).filter((k) => FORBIDDEN_ROUND_SECRET_KEYS.has(k));
}

export type PublicModelView = z.infer<typeof PublicModelViewSchema>;
export type PublicModelCatalog = z.infer<typeof PublicModelCatalogSchema>;
export type ModelDistributionResponse = z.infer<typeof ModelDistributionResponseSchema>;
export type SimulationModelResult = z.infer<typeof SimulationModelResultSchema>;
export type SimulationReport = z.infer<typeof SimulationReportSchema>;
export type PlayerRoundView = z.infer<typeof PlayerRoundViewSchema>;
export type IndependentVerificationRequest = z.infer<typeof IndependentVerificationRequestSchema>;
export type IndependentVerificationReport = z.infer<typeof IndependentVerificationReportSchema>;
