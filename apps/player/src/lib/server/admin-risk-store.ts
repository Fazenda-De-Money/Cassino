import "server-only";

import { timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LIMBO_TARGET_X100 } from "@core-zero/consumer-lab";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import type { EventBookV1, PresentationModelId } from "@/lib/presentation/event-book-types";

export const ADMIN_MODEL_IDS: readonly PresentationModelId[] = [
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
  "plinko",
  "limbo",
];

const THEORETICAL_RTP: Record<PresentationModelId, number> = {
  roulette_eu: 36 / 37,
  slots_3x1: 125597 / 131072,
  dice: 0.96,
  coinflip: 0.98,
  plinko: 619 / 640,
  limbo: 0.96,
};

export interface GameRiskConfig {
  modelId: PresentationModelId;
  enabled: boolean;
  minStakeMinor: number;
  maxStakeMinor: number;
  maxPayoutCapMinor: number;
  maxHouseLossMinor: number;
}

export interface GameRiskStats {
  rounds: number;
  wins: number;
  losses: number;
  totalStakedMinor: number;
  totalPayoutMinor: number;
  houseNetMinor: number;
  observedRtp: number | null;
  maxSinglePayoutMinor: number;
  pausedByRiskLimit: boolean;
}

export interface AdminRiskRoundEntry {
  roundId: string;
  modelId: PresentationModelId;
  mode: string;
  stakeMinor: number;
  payoutMinor: number;
  won: boolean;
  multiplierLabel: string;
  integrityHash: string;
  createdAt: string;
}

interface PersistedRiskState {
  configs: Record<PresentationModelId, GameRiskConfig>;
  stats: Record<PresentationModelId, GameRiskStats>;
  recentRounds: AdminRiskRoundEntry[];
}

export interface AdminRiskGameView {
  modelId: PresentationModelId;
  title: string;
  theoreticalRtp: number;
  config: GameRiskConfig;
  stats: GameRiskStats;
}

export interface AdminRiskSnapshot {
  updatedAt: string;
  totals: {
    rounds: number;
    totalStakedMinor: number;
    totalPayoutMinor: number;
    houseNetMinor: number;
    observedRtp: number | null;
  };
  games: AdminRiskGameView[];
  recentRounds: AdminRiskRoundEntry[];
}

const DEFAULT_STORE_PATH = "/tmp/core-zero-admin-risk-v1.json";

function resolveStorePath(): string {
  return process.env.CORE_ZERO_RISK_STORE_PATH?.trim() || DEFAULT_STORE_PATH;
}

function createDefaultConfig(modelId: PresentationModelId): GameRiskConfig {
  const spec = CATALOG_V1_MODELS[modelId];
  return {
    modelId,
    enabled: true,
    minStakeMinor: spec.stakeMinMinor,
    maxStakeMinor: spec.stakeMaxMinor,
    maxPayoutCapMinor: 0,
    maxHouseLossMinor: 0,
  };
}

function createEmptyStats(): GameRiskStats {
  return {
    rounds: 0,
    wins: 0,
    losses: 0,
    totalStakedMinor: 0,
    totalPayoutMinor: 0,
    houseNetMinor: 0,
    observedRtp: null,
    maxSinglePayoutMinor: 0,
    pausedByRiskLimit: false,
  };
}

function buildDefaultState(): PersistedRiskState {
  const configs = {} as Record<PresentationModelId, GameRiskConfig>;
  const stats = {} as Record<PresentationModelId, GameRiskStats>;
  for (const id of ADMIN_MODEL_IDS) {
    configs[id] = createDefaultConfig(id);
    stats[id] = createEmptyStats();
  }
  return { configs, stats, recentRounds: [] };
}

function isRiskBreached(cfg: GameRiskConfig, st: GameRiskStats): boolean {
  if (cfg.maxHouseLossMinor <= 0) return false;
  const houseLossMinor = st.totalPayoutMinor - st.totalStakedMinor;
  return houseLossMinor >= cfg.maxHouseLossMinor;
}

function loadState(): PersistedRiskState {
  const filePath = resolveStorePath();
  const base = buildDefaultState();
  try {
    if (!existsSync(filePath)) return base;
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedRiskState>;
    for (const id of ADMIN_MODEL_IDS) {
      if (parsed.configs?.[id]) {
        const c = parsed.configs[id];
        const spec = CATALOG_V1_MODELS[id];
        base.configs[id] = {
          modelId: id,
          enabled: Boolean(c.enabled),
          minStakeMinor: Math.max(spec.stakeMinMinor, Number(c.minStakeMinor) || spec.stakeMinMinor),
          maxStakeMinor: Math.min(spec.stakeMaxMinor, Math.max(spec.stakeMinMinor, Number(c.maxStakeMinor) || spec.stakeMaxMinor)),
          maxPayoutCapMinor: Math.max(0, Number(c.maxPayoutCapMinor) || 0),
          maxHouseLossMinor: Math.max(0, Number(c.maxHouseLossMinor) || 0),
        };
        if (base.configs[id].minStakeMinor > base.configs[id].maxStakeMinor) {
          base.configs[id].minStakeMinor = base.configs[id].maxStakeMinor;
        }
      }
      if (parsed.stats?.[id]) {
        const s = parsed.stats[id];
        const staked = Math.max(0, Number(s.totalStakedMinor) || 0);
        const payout = Math.max(0, Number(s.totalPayoutMinor) || 0);
        base.stats[id] = {
          rounds: Math.max(0, Number(s.rounds) || 0),
          wins: Math.max(0, Number(s.wins) || 0),
          losses: Math.max(0, Number(s.losses) || 0),
          totalStakedMinor: staked,
          totalPayoutMinor: payout,
          houseNetMinor: staked - payout,
          observedRtp: staked > 0 ? payout / staked : null,
          maxSinglePayoutMinor: Math.max(0, Number(s.maxSinglePayoutMinor) || 0),
          pausedByRiskLimit: false,
        };
        base.stats[id].pausedByRiskLimit = isRiskBreached(base.configs[id], base.stats[id]);
      }
    }
    if (Array.isArray(parsed.recentRounds)) {
      base.recentRounds = parsed.recentRounds.slice(0, 30);
    }
  } catch {
    // Fallback silencioso para estado padrão em memória
  }
  return base;
}

function saveState(state: PersistedRiskState): void {
  const filePath = resolveStorePath();
  try {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify(state), "utf8");
  } catch {
    // Ignora falha de I/O em ambientes somente leitura
  }
}

export function estimateMaxMultiplierX100ForRisk(modelId: PresentationModelId, mode: string): number {
  if (modelId === "plinko") {
    return mode === "HIGH" ? 2900 : mode === "LOW" ? 550 : 1300;
  }
  if (modelId === "limbo") {
    return LIMBO_TARGET_X100[mode] ?? 200;
  }
  if (modelId === "roulette_eu") {
    if (mode === "STRAIGHT") return 3600;
    if (mode.startsWith("DOZEN_")) return 300;
    return 200;
  }
  if (modelId === "dice") {
    if (mode === "EXACT") return 576;
    if (mode === "OVER_4") return 288;
    return 192;
  }
  if (modelId === "coinflip") return 196;
  return 80000;
}

export function verifyAdminPin(pin: string | null): boolean {
  if (!pin) return false;
  const expected = process.env.CORE_ZERO_ADMIN_PIN?.trim() || "COREZERO-ADMIN";
  const a = Buffer.from(pin, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function getAdminRiskSnapshot(): AdminRiskSnapshot {
  const state = loadState();
  let totalRounds = 0;
  let totalStakedMinor = 0;
  let totalPayoutMinor = 0;

  const games: AdminRiskGameView[] = ADMIN_MODEL_IDS.map((modelId) => {
    const cfg = state.configs[modelId];
    const st = state.stats[modelId];
    st.pausedByRiskLimit = isRiskBreached(cfg, st);
    totalRounds += st.rounds;
    totalStakedMinor += st.totalStakedMinor;
    totalPayoutMinor += st.totalPayoutMinor;

    return {
      modelId,
      title: CATALOG_V1_MODELS[modelId].title,
      theoreticalRtp: THEORETICAL_RTP[modelId],
      config: cfg,
      stats: st,
    };
  });

  return {
    updatedAt: new Date().toISOString(),
    totals: {
      rounds: totalRounds,
      totalStakedMinor,
      totalPayoutMinor,
      houseNetMinor: totalStakedMinor - totalPayoutMinor,
      observedRtp: totalStakedMinor > 0 ? totalPayoutMinor / totalStakedMinor : null,
    },
    games,
    recentRounds: state.recentRounds,
  };
}

export type RiskPreCheckResult =
  | { allowed: true }
  | { allowed: false; status: 400 | 409; reason: string };

export function evaluateRiskBeforeRound(input: {
  modelId: PresentationModelId;
  mode: string;
  stakeMinor: number;
}): RiskPreCheckResult {
  const state = loadState();
  const cfg = state.configs[input.modelId];
  const st = state.stats[input.modelId];

  if (!cfg.enabled) {
    return { allowed: false, status: 409, reason: "Jogo pausado temporariamente pela administração." };
  }

  if (isRiskBreached(cfg, st)) {
    return {
      allowed: false,
      status: 409,
      reason: "Limite de perda máxima da casa atingido para este jogo. Ajuste ou zere em /admin.",
    };
  }

  if (input.stakeMinor < cfg.minStakeMinor || input.stakeMinor > cfg.maxStakeMinor) {
    return {
      allowed: false,
      status: 400,
      reason: `Aposta permitida pela mesa entre ${(cfg.minStakeMinor / 100).toFixed(2)} e ${(cfg.maxStakeMinor / 100).toFixed(2)} FCRED.`,
    };
  }

  if (cfg.maxPayoutCapMinor > 0) {
    const maxMultX100 = estimateMaxMultiplierX100ForRisk(input.modelId, input.mode);
    const maxPotentialPayout = Math.round((input.stakeMinor * maxMultX100) / 100);
    if (maxPotentialPayout > cfg.maxPayoutCapMinor) {
      return {
        allowed: false,
        status: 400,
        reason: `Prêmio potencial (${(maxPotentialPayout / 100).toFixed(2)} FCRED) excede o teto da mesa (${(cfg.maxPayoutCapMinor / 100).toFixed(2)} FCRED).`,
      };
    }
  }

  return { allowed: true };
}

export function recordCompletedRound(book: EventBookV1): void {
  const state = loadState();
  const modelId = book.model.model_id;
  const st = state.stats[modelId];
  const cfg = state.configs[modelId];
  const s = book.authoritative_summary;

  st.rounds += 1;
  if (s.won) st.wins += 1;
  else st.losses += 1;

  st.totalStakedMinor += s.stake_minor;
  st.totalPayoutMinor += s.payout_minor;
  st.houseNetMinor = st.totalStakedMinor - st.totalPayoutMinor;
  st.observedRtp = st.totalStakedMinor > 0 ? st.totalPayoutMinor / st.totalStakedMinor : null;
  if (s.payout_minor > st.maxSinglePayoutMinor) {
    st.maxSinglePayoutMinor = s.payout_minor;
  }
  st.pausedByRiskLimit = isRiskBreached(cfg, st);

  const multNum = (s.multiplier_num / s.multiplier_den).toFixed(2).replace(".", ",");
  const entry: AdminRiskRoundEntry = {
    roundId: s.round_id,
    modelId,
    mode: book.model.mode,
    stakeMinor: s.stake_minor,
    payoutMinor: s.payout_minor,
    won: s.won,
    multiplierLabel: `${multNum}×`,
    integrityHash: s.outcome_integrity_hash,
    createdAt: new Date().toISOString(),
  };

  state.recentRounds = [entry, ...state.recentRounds.slice(0, 29)];
  saveState(state);
}

export function updateGameRiskConfig(
  modelId: PresentationModelId,
  patch: Partial<Omit<GameRiskConfig, "modelId">>,
): AdminRiskSnapshot {
  const state = loadState();
  const spec = CATALOG_V1_MODELS[modelId];
  const prev = state.configs[modelId];

  const minStake = patch.minStakeMinor !== undefined
    ? Math.max(spec.stakeMinMinor, Math.min(spec.stakeMaxMinor, Math.round(patch.minStakeMinor)))
    : prev.minStakeMinor;
  const maxStake = patch.maxStakeMinor !== undefined
    ? Math.max(minStake, Math.min(spec.stakeMaxMinor, Math.round(patch.maxStakeMinor)))
    : Math.max(minStake, prev.maxStakeMinor);

  state.configs[modelId] = {
    modelId,
    enabled: patch.enabled !== undefined ? patch.enabled : prev.enabled,
    minStakeMinor: minStake,
    maxStakeMinor: maxStake,
    maxPayoutCapMinor: patch.maxPayoutCapMinor !== undefined ? Math.max(0, Math.round(patch.maxPayoutCapMinor)) : prev.maxPayoutCapMinor,
    maxHouseLossMinor: patch.maxHouseLossMinor !== undefined ? Math.max(0, Math.round(patch.maxHouseLossMinor)) : prev.maxHouseLossMinor,
  };
  state.stats[modelId].pausedByRiskLimit = isRiskBreached(state.configs[modelId], state.stats[modelId]);
  saveState(state);
  return getAdminRiskSnapshot();
}

export function resetAdminRiskStats(modelId?: PresentationModelId): AdminRiskSnapshot {
  const state = loadState();
  if (modelId) {
    state.stats[modelId] = createEmptyStats();
    state.recentRounds = state.recentRounds.filter((r) => r.modelId !== modelId);
  } else {
    for (const id of ADMIN_MODEL_IDS) {
      state.stats[id] = createEmptyStats();
    }
    state.recentRounds = [];
  }
  saveState(state);
  return getAdminRiskSnapshot();
}
