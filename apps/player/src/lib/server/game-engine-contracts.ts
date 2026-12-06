import { z } from "zod";

export const PaytableEntrySchema = z.object({
  rule_id: z.string().min(1),
  description: z.string().min(1),
  probability_num: z.number().int().nonnegative(),
  probability_den: z.number().int().positive(),
  multiplier_num: z.number().int().nonnegative(),
  multiplier_den: z.number().int().positive(),
});

export const ModeAnalyticsSchema = z.object({
  mode: z.string().min(1),
  theoretical_rtp: z.number(),
  house_edge: z.number(),
  variance: z.number(),
  std_dev: z.number(),
  hit_frequency: z.number(),
});

export const GameEngineModelSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  outcome_space_size: z.number().int().positive(),
  distribution_summary: z.string().min(1),
  paytable: z.array(PaytableEntrySchema).min(1),
  modes: z.array(ModeAnalyticsSchema).min(1),
  default_mode: z.string().min(1),
  reel_strips: z.array(z.array(z.string())).optional(),
  spec_digest: z.string().min(1),
});

export const GameEngineModelsListResponseSchema = z.object({
  currency: z.string().min(1),
  models: z.array(GameEngineModelSchema),
});

export type PaytableEntry = z.infer<typeof PaytableEntrySchema>;
export type ModeAnalytics = z.infer<typeof ModeAnalyticsSchema>;
export type GameEngineModel = z.infer<typeof GameEngineModelSchema>;

export interface VerificationRunRecord {
  runId: string;
  suite: string;
  sampleSize: number;
  observedRtp: number;
  zScore: number;
  chiSquarePValue: number;
  ci95HalfWidth: number;
  withinCi95: boolean;
  sourceKind: "OBSERVED_LIVE" | "DOCUMENTED_FIXTURE";
}

export type EngineAvailability = "LIVE_GAME_ENGINE" | "NOT_CONFIGURED" | "UNAVAILABLE" | "INVALID_RESPONSE";

import type { PublicModelView } from "./t02-contracts";

export interface CatalogModelView {
  model: GameEngineModel;
  category: "dice" | "coinflip" | "roulette" | "slots" | "plinko" | "limbo";
  authoritative: boolean;
  dataOrigin: "LIVE_GAME_ENGINE" | "LIVE_SIM_REPORT" | "DOCUMENTED_FIXTURE";
  availability: EngineAvailability;
  documentationSummary: string;
  verificationHistory: VerificationRunRecord[];
  renderHints?: PublicModelView["render_hints"];
  paramSchema?: PublicModelView["param_schema"];
  declaredDistribution?: PublicModelView["declared_distribution"];
}

export interface CatalogResponsePayload {
  currency: "FCRED";
  engineStatus: EngineAvailability;
  engineEndpoint: string;
  detail: string;
  checkedAt: string;
  models: CatalogModelView[];
}
