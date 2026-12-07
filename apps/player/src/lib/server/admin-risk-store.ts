import "server-only";

import { timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LIMBO_TARGET_X100 } from "@core-zero/consumer-lab";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import type { EventBookV1, PresentationModelId } from "@/lib/presentation/event-book-types";

export type ArcadeGameId =
  | "mines"
  | "crash"
  | "wheel"
  | "jackpot"
  | "obsidian_bull"
  | "lunar_rabbit"
  | "imperial_tiger";
export type AdminManagedGameId = PresentationModelId | ArcadeGameId;

export const ADMIN_ARCADE_IDS: readonly ArcadeGameId[] = [
  "mines",
  "crash",
  "wheel",
  "jackpot",
  "obsidian_bull",
  "lunar_rabbit",
  "imperial_tiger",
];

export const ADMIN_MODEL_IDS: readonly AdminManagedGameId[] = [
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
  "plinko",
  "limbo",
  "mines",
  "crash",
  "wheel",
  "jackpot",
  "obsidian_bull",
  "lunar_rabbit",
  "imperial_tiger",
];

interface ManagedGameMeta {
  title: string;
  theoreticalRtp: number;
  stakeMinMinor: number;
  stakeMaxMinor: number;
  routeHref: string;
}

const MANAGED_GAME_META: Record<AdminManagedGameId, ManagedGameMeta> = {
  roulette_eu: {
    title: CATALOG_V1_MODELS.roulette_eu.title,
    theoreticalRtp: 36 / 37,
    stakeMinMinor: CATALOG_V1_MODELS.roulette_eu.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.roulette_eu.stakeMaxMinor,
    routeHref: "/simulation/roulette_eu",
  },
  slots_3x1: {
    title: CATALOG_V1_MODELS.slots_3x1.title,
    theoreticalRtp: 125597 / 131072,
    stakeMinMinor: CATALOG_V1_MODELS.slots_3x1.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.slots_3x1.stakeMaxMinor,
    routeHref: "/simulation/slots_3x1",
  },
  dice: {
    title: CATALOG_V1_MODELS.dice.title,
    theoreticalRtp: 0.96,
    stakeMinMinor: CATALOG_V1_MODELS.dice.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.dice.stakeMaxMinor,
    routeHref: "/simulation/dice",
  },
  coinflip: {
    title: CATALOG_V1_MODELS.coinflip.title,
    theoreticalRtp: 0.98,
    stakeMinMinor: CATALOG_V1_MODELS.coinflip.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.coinflip.stakeMaxMinor,
    routeHref: "/simulation/coinflip",
  },
  plinko: {
    title: CATALOG_V1_MODELS.plinko.title,
    theoreticalRtp: 619 / 640,
    stakeMinMinor: CATALOG_V1_MODELS.plinko.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.plinko.stakeMaxMinor,
    routeHref: "/simulation/plinko",
  },
  limbo: {
    title: CATALOG_V1_MODELS.limbo.title,
    theoreticalRtp: 0.96,
    stakeMinMinor: CATALOG_V1_MODELS.limbo.stakeMinMinor,
    stakeMaxMinor: CATALOG_V1_MODELS.limbo.stakeMaxMinor,
    routeHref: "/simulation/limbo",
  },
  mines: {
    title: "Minas Esmeralda",
    theoreticalRtp: 0.96,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/mines",
  },
  crash: {
    title: "Crash Multiplicador",
    theoreticalRtp: 0.96,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/crash",
  },
  wheel: {
    title: "Roda Esmeralda",
    theoreticalRtp: 0.96,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/wheel",
  },
  jackpot: {
    title: "Anel Jackpot",
    theoreticalRtp: 0.96,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/jackpot",
  },
  obsidian_bull: {
    title: "Touro Obsidiana 3-4-3",
    theoreticalRtp: 0.962,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/obsidian-bull",
  },
  lunar_rabbit: {
    title: "Coelho Lunar 3-4-3",
    theoreticalRtp: 0.962,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/lunar-rabbit",
  },
  imperial_tiger: {
    title: "Tigre Imperial 3×3",
    theoreticalRtp: 0.963,
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    routeHref: "/demos/imperial-tiger",
  },
};

export interface GameRiskConfig {
  modelId: AdminManagedGameId;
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
  modelId: AdminManagedGameId;
  mode: string;
  stakeMinor: number;
  payoutMinor: number;
  won: boolean;
  multiplierLabel: string;
  integrityHash: string;
  createdAt: string;
}

interface PersistedRiskState {
  configs: Record<AdminManagedGameId, GameRiskConfig>;
  stats: Record<AdminManagedGameId, GameRiskStats>;
  recentRounds: AdminRiskRoundEntry[];
}

export interface AdminRiskGameView {
  modelId: AdminManagedGameId;
  title: string;
  routeHref: string;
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

function createDefaultConfig(modelId: AdminManagedGameId): GameRiskConfig {
  const meta = MANAGED_GAME_META[modelId];
  return {
    modelId,
    enabled: true,
    minStakeMinor: meta.stakeMinMinor,
    maxStakeMinor: meta.stakeMaxMinor,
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
  const configs = {} as Record<AdminManagedGameId, GameRiskConfig>;
  const stats = {} as Record<AdminManagedGameId, GameRiskStats>;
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
    if (!existsSync(/*turbopackIgnore: true*/ filePath)) return base;
    const raw = readFileSync(/*turbopackIgnore: true*/ filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedRiskState>;
    for (const id of ADMIN_MODEL_IDS) {
      const meta = MANAGED_GAME_META[id];
      if (parsed.configs?.[id]) {
        const c = parsed.configs[id];
        base.configs[id] = {
          modelId: id,
          enabled: Boolean(c.enabled),
          minStakeMinor: Math.max(meta.stakeMinMinor, Number(c.minStakeMinor) || meta.stakeMinMinor),
          maxStakeMinor: Math.min(meta.stakeMaxMinor, Math.max(meta.stakeMinMinor, Number(c.maxStakeMinor) || meta.stakeMaxMinor)),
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

export function estimateMaxMultiplierX100ForRisk(modelId: AdminManagedGameId, mode: string): number {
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
  if (modelId === "wheel") {
    if (mode === "TURBO") return 600;
    if (mode === "GOLD") return 400;
    return 300;
  }
  if (modelId === "jackpot") {
    const map: Record<string, number> = {
      esmeralda: 320,
      ouro: 384,
      jade: 480,
      ambar: 640,
      onix: 960,
    };
    return map[mode] ?? 960;
  }
  if (modelId === "mines" || modelId === "crash") return 2500;
  if (modelId === "obsidian_bull" || modelId === "lunar_rabbit") return 20000;
  if (modelId === "imperial_tiger") return 250000;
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
    const meta = MANAGED_GAME_META[modelId];
    st.pausedByRiskLimit = isRiskBreached(cfg, st);
    totalRounds += st.rounds;
    totalStakedMinor += st.totalStakedMinor;
    totalPayoutMinor += st.totalPayoutMinor;

    return {
      modelId,
      title: meta.title,
      routeHref: meta.routeHref,
      theoreticalRtp: meta.theoreticalRtp,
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
  modelId: AdminManagedGameId;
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

function appendRoundStat(entry: AdminRiskRoundEntry): void {
  const state = loadState();
  const st = state.stats[entry.modelId];
  const cfg = state.configs[entry.modelId];

  st.rounds += 1;
  if (entry.won) st.wins += 1;
  else st.losses += 1;

  st.totalStakedMinor += entry.stakeMinor;
  st.totalPayoutMinor += entry.payoutMinor;
  st.houseNetMinor = st.totalStakedMinor - st.totalPayoutMinor;
  st.observedRtp = st.totalStakedMinor > 0 ? st.totalPayoutMinor / st.totalStakedMinor : null;
  if (entry.payoutMinor > st.maxSinglePayoutMinor) {
    st.maxSinglePayoutMinor = entry.payoutMinor;
  }
  st.pausedByRiskLimit = isRiskBreached(cfg, st);
  state.recentRounds = [entry, ...state.recentRounds.slice(0, 29)];
  saveState(state);
}

export function recordCompletedRound(book: EventBookV1): void {
  const s = book.authoritative_summary;
  const multNum = (s.multiplier_num / s.multiplier_den).toFixed(2).replace(".", ",");
  appendRoundStat({
    roundId: s.round_id,
    modelId: book.model.model_id,
    mode: book.model.mode,
    stakeMinor: s.stake_minor,
    payoutMinor: s.payout_minor,
    won: s.won,
    multiplierLabel: `${multNum}×`,
    integrityHash: s.outcome_integrity_hash,
    createdAt: new Date().toISOString(),
  });
}

export function recordArcadeRound(input: {
  roundId: string;
  modelId: ArcadeGameId;
  mode: string;
  stakeMinor: number;
  payoutMinor: number;
  won: boolean;
  multiplierLabel: string;
  integrityHash: string;
}): void {
  appendRoundStat({
    ...input,
    createdAt: new Date().toISOString(),
  });
}

export function updateGameRiskConfig(
  modelId: AdminManagedGameId,
  patch: Partial<Omit<GameRiskConfig, "modelId">>,
): AdminRiskSnapshot {
  const state = loadState();
  const meta = MANAGED_GAME_META[modelId];
  const prev = state.configs[modelId];

  const minStake = patch.minStakeMinor !== undefined
    ? Math.max(meta.stakeMinMinor, Math.min(meta.stakeMaxMinor, Math.round(patch.minStakeMinor)))
    : prev.minStakeMinor;
  const maxStake = patch.maxStakeMinor !== undefined
    ? Math.max(minStake, Math.min(meta.stakeMaxMinor, Math.round(patch.maxStakeMinor)))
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

export function resetAdminRiskStats(modelId?: AdminManagedGameId): AdminRiskSnapshot {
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
