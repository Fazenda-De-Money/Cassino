import "server-only";
import { randomInt } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

export const ALLOWED_STAKE_GAMES = [
  "0_0_lines",
  "0_0_ways",
  "0_0_cluster",
  "0_0_scatter",
] as const;

export type StakeGameId = (typeof ALLOWED_STAKE_GAMES)[number];

const ALLOWED_GAME_SET = new Set<string>(ALLOWED_STAKE_GAMES);
const API_AMOUNT_MULTIPLIER = 1_000_000;
const INITIAL_BALANCE_AMOUNT = 10_000 * API_AMOUNT_MULTIPLIER;
const MIN_BET_AMOUNT = 100_000;
const MAX_BET_AMOUNT = 100_000_000;
const MAX_SESSIONS = 500;

interface StakePoolRound {
  payoutMultiplier: number;
  events: unknown[];
}

interface StakeGamePool {
  game: StakeGameId;
  base: StakePoolRound[];
  bonus: StakePoolRound[];
}

interface StakeRoundResult {
  betID: number;
  amount: number;
  payout: number;
  payoutMultiplier: number;
  active: boolean;
  state: unknown[];
  mode: "BASE" | "BONUS";
  event: null;
}

interface StakeSession {
  balanceAmount: number;
  currency: string;
  betCounter: number;
  lastRound: StakeRoundResult | null;
}

const poolCache = new Map<StakeGameId, StakeGamePool>();
const sessions = new Map<string, StakeSession>();

export function isAllowedStakeGame(game: string): game is StakeGameId {
  return ALLOWED_GAME_SET.has(game);
}

function resolvePoolPath(game: StakeGameId): string {
  const candidates = [
    path.join(process.cwd(), "src/lib/server/stake-rgs-pools", `${game}.json.gz`),
    path.join(process.cwd(), "apps/player/src/lib/server/stake-rgs-pools", `${game}.json.gz`),
  ];
  for (const candidate of candidates) {
    if (existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }
  throw new Error(`Pool do Math SDK ausente para ${game}`);
}

function loadGamePool(game: StakeGameId): StakeGamePool {
  const cached = poolCache.get(game);
  if (cached) return cached;

  const filePath = resolvePoolPath(game);
  const compressed = readFileSync(/*turbopackIgnore: true*/ filePath);
  const parsed = JSON.parse(gunzipSync(compressed).toString("utf8")) as StakeGamePool;
  if (!Array.isArray(parsed.base) || parsed.base.length === 0 || !Array.isArray(parsed.bonus) || parsed.bonus.length === 0) {
    throw new Error(`Pool inválida para ${game}`);
  }
  poolCache.set(game, parsed);
  return parsed;
}

function getOrCreateSession(sessionKey: string, currency = "USD"): StakeSession {
  const existing = sessions.get(sessionKey);
  if (existing) {
    // Move para o fim para manter LRU simples sob MAX_SESSIONS.
    sessions.delete(sessionKey);
    sessions.set(sessionKey, existing);
    return existing;
  }

  if (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) {
      sessions.delete(oldestKey);
    }
  }

  const created: StakeSession = {
    balanceAmount: INITIAL_BALANCE_AMOUNT,
    currency,
    betCounter: 1,
    lastRound: null,
  };
  sessions.set(sessionKey, created);
  return created;
}

function normalizeBetAmount(rawAmount: unknown): number {
  const numeric = typeof rawAmount === "number" ? rawAmount : Number(rawAmount);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return API_AMOUNT_MULTIPLIER;
  }
  return Math.min(MAX_BET_AMOUNT, Math.max(MIN_BET_AMOUNT, Math.round(numeric)));
}

export function clearStakeRgsSessionsForTest(): void {
  sessions.clear();
}

export interface StakeRgsHttpResult {
  status: number;
  body: Record<string, unknown>;
}

export function handleStakeRgsRequest(
  game: string,
  subPath: string,
  rawBody: Record<string, unknown>,
  ownerScope = "anonymous",
): StakeRgsHttpResult {
  if (!isAllowedStakeGame(game)) {
    return { status: 404, body: { error: `Jogo desconhecido: ${game}` } };
  }

  const rawSessionId =
    typeof rawBody.sessionID === "string" && rawBody.sessionID.trim().length > 0
      ? rawBody.sessionID.trim().slice(0, 80)
      : `default-${game}`;
  const rawCurrency =
    typeof rawBody.currency === "string" && rawBody.currency.trim().length > 0
      ? rawBody.currency.trim().toUpperCase().slice(0, 8)
      : "USD";

  const sess = getOrCreateSession(`${ownerScope}:${game}:${rawSessionId}`, rawCurrency);
  const endpoint = subPath.startsWith("/") ? subPath : `/${subPath}`;

  if (endpoint === "/wallet/authenticate") {
    return {
      status: 200,
      body: {
        balance: { amount: sess.balanceAmount, currency: sess.currency },
        config: {
          gameID: game,
          minBet: MIN_BET_AMOUNT,
          maxBet: MAX_BET_AMOUNT,
          stepBet: MIN_BET_AMOUNT,
          defaultBetLevel: API_AMOUNT_MULTIPLIER,
          betLevels: [100_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000],
          betModes: {
            BASE: { cost: 1.0 },
            BONUS: { cost: 100.0 },
          },
          jurisdiction: {
            socialCasino: false,
            disabledFullscreen: false,
            disabledTurbo: false,
            disabledSuperTurbo: false,
            disabledAutoplay: false,
            disabledSlamstop: false,
            disabledSpacebar: false,
            disabledBuyFeature: false,
            displayNetPosition: false,
            displayRTP: false,
            displaySessionTimer: false,
            minimumRoundDuration: 0,
          },
        },
        round: null,
      },
    };
  }

  if (endpoint === "/wallet/balance") {
    return {
      status: 200,
      body: {
        balance: { amount: sess.balanceAmount, currency: sess.currency },
      },
    };
  }

  if (endpoint === "/wallet/play") {
    const modeUpper = String(rawBody.mode ?? "BASE").toUpperCase() === "BONUS" ? "BONUS" : "BASE";
    const costFactor = modeUpper === "BONUS" ? 100.0 : 1.0;
    const betBase = normalizeBetAmount(rawBody.amount);
    const debitAmount = Math.round(betBase * costFactor);

    const pool = loadGamePool(game);
    const candidates = modeUpper === "BONUS" ? pool.bonus : pool.base;
    const roundData = candidates[randomInt(0, candidates.length)]!;

    const mult = (roundData.payoutMultiplier || 0) / 100;
    const payout = Math.round(betBase * mult);
    sess.balanceAmount = Math.max(0, sess.balanceAmount - debitAmount + payout);

    const round: StakeRoundResult = {
      betID: 9000 + sess.betCounter++,
      amount: debitAmount,
      payout,
      payoutMultiplier: mult,
      active: true,
      state: roundData.events,
      mode: modeUpper,
      event: null,
    };
    sess.lastRound = round;

    return {
      status: 200,
      body: {
        balance: { amount: sess.balanceAmount, currency: sess.currency },
        round,
      },
    };
  }

  if (endpoint === "/wallet/end-round") {
    if (sess.lastRound) {
      sess.lastRound.active = false;
    }
    return {
      status: 200,
      body: {
        balance: { amount: sess.balanceAmount, currency: sess.currency },
      },
    };
  }

  if (endpoint === "/bet/event") {
    return {
      status: 200,
      body: {
        event: typeof rawBody.event === "string" ? rawBody.event : "0",
      },
    };
  }

  return {
    status: 404,
    body: { error: `Endpoint Stake RGS desconhecido: ${endpoint}` },
  };
}
