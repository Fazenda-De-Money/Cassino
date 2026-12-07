import "server-only";

import { createHash, randomInt, randomUUID } from "node:crypto";
import { generateTigerSpinOutcome } from "@/lib/fortune-tiger/engine";
import {
  evaluate343Grid,
  LUNAR_RABBIT_SYMBOL_BY_ID,
  LUNAR_RABBIT_WEIGHTED_REEL_STRIP,
  type Fortune343Columns,
  type Fortune343SymbolMeta,
} from "@/lib/obsidian-bull/fortune-343-themes";
import {
  evaluateObsidianBullGrid,
  WEIGHTED_REEL_STRIP,
  type ObsidianBullColumns,
  type ObsidianSymbolId,
} from "@/lib/obsidian-bull/symbols";
import { JACKPOT_GROUPS } from "@/lib/portfolio-10d1/demo-scenarios";
import { evaluateRiskBeforeRound, recordArcadeRound } from "@/lib/server/admin-risk-store";

export class ArcadeValidationError extends Error {
  status: 400 | 409;
  constructor(message: string, status: 400 | 409 = 400) {
    super(message);
    this.name = "ArcadeValidationError";
    this.status = status;
  }
}

export type WheelRiskProfile = "CLASSIC" | "GOLD" | "TURBO";

export interface WheelSegmentConfig {
  index: number;
  label: string;
  multiplierX100: number;
  tier: "obsidian" | "emerald" | "gold";
}

export const WHEEL_RISK_BOARDS: Record<WheelRiskProfile, readonly WheelSegmentConfig[]> = {
  CLASSIC: [0, 120, 150, 0, 120, 200, 0, 120, 150, 300, 0, 0].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multiplierX100: mult,
    tier: mult >= 200 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
  GOLD: [0, 0, 150, 0, 200, 0, 150, 0, 250, 0, 400, 0].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multiplierX100: mult,
    tier: mult >= 250 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
  TURBO: [0, 0, 0, 250, 0, 0, 0, 300, 0, 0, 0, 600].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multiplierX100: mult,
    tier: mult >= 300 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
};

const JACKPOT_MULTIPLIER_X100: Record<string, number> = {
  esmeralda: 320,
  ouro: 384,
  jade: 480,
  ambar: 640,
  onix: 960,
};

interface ActiveMinesSession {
  gameId: string;
  stakeMinor: number;
  mineCount: number;
  mineIndices: number[];
  openedSafe: number[];
  settled: boolean;
  integrityCommit: string;
  createdAt: number;
}

interface ActiveCrashSession {
  gameId: string;
  stakeMinor: number;
  crashPointX100: number;
  roll: number;
  settled: boolean;
  integrityCommit: string;
  createdAt: number;
}

const minesSessions = new Map<string, ActiveMinesSession>();
const crashSessions = new Map<string, ActiveCrashSession>();

function pruneOldSessions<T extends { createdAt: number; settled: boolean }>(store: Map<string, T>) {
  if (store.size <= 150) return;
  const entries = [...store.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
  for (const [key] of entries.slice(0, store.size - 100)) {
    store.delete(key);
  }
}

function makeHash(input: string): string {
  return `live-${createHash("sha256").update(input).digest("hex").slice(0, 32)}`;
}

export function computeMinesMultiplierX100(mineCount: number, safeOpened: number): number {
  if (safeOpened <= 0) return 100;
  let probRatio = 1;
  for (let i = 0; i < safeOpened; i += 1) {
    probRatio *= (25 - i) / (25 - mineCount - i);
  }
  return Math.max(101, Math.floor(96 * probRatio));
}

export function startMinesRound(input: { stakeMinor: number; mineCount: number }) {
  if (![1, 3, 5, 10, 15].includes(input.mineCount)) {
    throw new ArcadeValidationError("Quantidade de minas permitida: 1, 3, 5, 10 ou 15.");
  }
  const risk = evaluateRiskBeforeRound({
    modelId: "mines",
    mode: `${input.mineCount}_MINAS`,
    stakeMinor: input.stakeMinor,
  });
  if (!risk.allowed) {
    throw new ArcadeValidationError(risk.reason, risk.status);
  }

  const deck = Array.from({ length: 25 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const tmp = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = tmp;
  }
  const mineIndices = deck.slice(0, input.mineCount).sort((a, b) => a - b);
  const gameId = `mines-${randomUUID().slice(0, 10)}`;
  const integrityCommit = makeHash(`${gameId}:${mineIndices.join(",")}:${input.stakeMinor}`);

  pruneOldSessions(minesSessions);
  minesSessions.set(gameId, {
    gameId,
    stakeMinor: input.stakeMinor,
    mineCount: input.mineCount,
    mineIndices,
    openedSafe: [],
    settled: false,
    integrityCommit,
    createdAt: Date.now(),
  });

  return {
    gameId,
    stakeMinor: input.stakeMinor,
    mineCount: input.mineCount,
    nextMultiplierX100: computeMinesMultiplierX100(input.mineCount, 1),
    integrityCommit,
  };
}

export function pickMinesTile(input: { gameId: string; tileIndex: number }) {
  if (!Number.isInteger(input.tileIndex) || input.tileIndex < 0 || input.tileIndex > 24) {
    throw new ArcadeValidationError("Casa do tabuleiro inválida (0..24).");
  }
  const session = minesSessions.get(input.gameId);
  if (!session || session.settled) {
    throw new ArcadeValidationError("Partida de Minas não encontrada ou já encerrada.", 409);
  }
  if (session.openedSafe.includes(input.tileIndex)) {
    throw new ArcadeValidationError("Esta casa já foi aberta.");
  }

  if (session.mineIndices.includes(input.tileIndex)) {
    session.settled = true;
    recordArcadeRound({
      roundId: session.gameId,
      modelId: "mines",
      mode: `${session.mineCount}_MINAS`,
      stakeMinor: session.stakeMinor,
      payoutMinor: 0,
      won: false,
      multiplierLabel: "0,00×",
      integrityHash: session.integrityCommit,
    });
    return {
      status: "exploded" as const,
      tileIndex: input.tileIndex,
      mineIndices: session.mineIndices,
      openedSafe: session.openedSafe,
      payoutMinor: 0,
      multiplierX100: 0,
    };
  }

  session.openedSafe.push(input.tileIndex);
  const safeCount = session.openedSafe.length;
  const maxSafe = 25 - session.mineCount;
  const currentMultiplierX100 = computeMinesMultiplierX100(session.mineCount, safeCount);
  const currentPayoutMinor = Math.round((session.stakeMinor * currentMultiplierX100) / 100);

  if (safeCount >= maxSafe) {
    session.settled = true;
    recordArcadeRound({
      roundId: session.gameId,
      modelId: "mines",
      mode: `${session.mineCount}_MINAS`,
      stakeMinor: session.stakeMinor,
      payoutMinor: currentPayoutMinor,
      won: true,
      multiplierLabel: `${(currentMultiplierX100 / 100).toFixed(2).replace(".", ",")}×`,
      integrityHash: session.integrityCommit,
    });
    return {
      status: "cleared" as const,
      tileIndex: input.tileIndex,
      safeCount,
      mineIndices: session.mineIndices,
      openedSafe: [...session.openedSafe],
      currentMultiplierX100,
      payoutMinor: currentPayoutMinor,
    };
  }

  return {
    status: "safe" as const,
    tileIndex: input.tileIndex,
    safeCount,
    openedSafe: [...session.openedSafe],
    currentMultiplierX100,
    currentPayoutMinor,
    nextMultiplierX100: computeMinesMultiplierX100(session.mineCount, safeCount + 1),
  };
}

export function cashoutMinesRound(input: { gameId: string }) {
  const session = minesSessions.get(input.gameId);
  if (!session || session.settled) {
    throw new ArcadeValidationError("Partida de Minas não encontrada ou já encerrada.", 409);
  }
  if (session.openedSafe.length === 0) {
    throw new ArcadeValidationError("Abra ao menos uma gema antes de sacar.");
  }

  session.settled = true;
  const multiplierX100 = computeMinesMultiplierX100(session.mineCount, session.openedSafe.length);
  const payoutMinor = Math.round((session.stakeMinor * multiplierX100) / 100);

  recordArcadeRound({
    roundId: session.gameId,
    modelId: "mines",
    mode: `${session.mineCount}_MINAS`,
    stakeMinor: session.stakeMinor,
    payoutMinor,
    won: true,
    multiplierLabel: `${(multiplierX100 / 100).toFixed(2).replace(".", ",")}×`,
    integrityHash: session.integrityCommit,
  });

  return {
    status: "cashed_out" as const,
    payoutMinor,
    multiplierX100,
    mineIndices: session.mineIndices,
    openedSafe: session.openedSafe,
  };
}

export function startCrashRound(input: { stakeMinor: number }) {
  const risk = evaluateRiskBeforeRound({
    modelId: "crash",
    mode: "CLASSIC",
    stakeMinor: input.stakeMinor,
  });
  if (!risk.allowed) {
    throw new ArcadeValidationError(risk.reason, risk.status);
  }

  const roll = randomInt(0, 10000);
  const crashPointX100 = roll < 9600 ? Math.min(10000, Math.max(101, Math.floor(960000 / (roll + 1)))) : 100;
  const gameId = `crash-${randomUUID().slice(0, 10)}`;
  const integrityCommit = makeHash(`${gameId}:${roll}:${crashPointX100}:${input.stakeMinor}`);

  pruneOldSessions(crashSessions);
  crashSessions.set(gameId, {
    gameId,
    stakeMinor: input.stakeMinor,
    crashPointX100,
    roll,
    settled: false,
    integrityCommit,
    createdAt: Date.now(),
  });

  return {
    gameId,
    stakeMinor: input.stakeMinor,
    crashPointX100,
    integrityCommit,
  };
}

export function settleCrashRound(input: { gameId: string; cashedOutAtX100: number | null }) {
  const session = crashSessions.get(input.gameId);
  if (!session || session.settled) {
    throw new ArcadeValidationError("Rodada de Crash inválida ou já liquidada.", 409);
  }

  session.settled = true;
  const claimed = input.cashedOutAtX100;
  const won =
    claimed !== null &&
    Number.isInteger(claimed) &&
    claimed >= 101 &&
    claimed <= session.crashPointX100;
  const settledMultX100 = won ? claimed : 0;
  const payoutMinor = won ? Math.round((session.stakeMinor * settledMultX100) / 100) : 0;

  recordArcadeRound({
    roundId: session.gameId,
    modelId: "crash",
    mode: won ? `SACOU_${(settledMultX100 / 100).toFixed(2)}X` : `CRASH_${(session.crashPointX100 / 100).toFixed(2)}X`,
    stakeMinor: session.stakeMinor,
    payoutMinor,
    won,
    multiplierLabel: `${(settledMultX100 / 100).toFixed(2).replace(".", ",")}×`,
    integrityHash: session.integrityCommit,
  });

  return {
    gameId: session.gameId,
    won,
    payoutMinor,
    settledMultiplierX100: settledMultX100,
    crashPointX100: session.crashPointX100,
  };
}

export function spinWheelRound(input: { stakeMinor: number; risk: WheelRiskProfile }) {
  const board = WHEEL_RISK_BOARDS[input.risk];
  if (!board) {
    throw new ArcadeValidationError("Perfil de roda inválido.");
  }

  const riskDecision = evaluateRiskBeforeRound({
    modelId: "wheel",
    mode: input.risk,
    stakeMinor: input.stakeMinor,
  });
  if (!riskDecision.allowed) {
    throw new ArcadeValidationError(riskDecision.reason, riskDecision.status);
  }

  const segmentIndex = randomInt(0, board.length);
  const seg = board[segmentIndex]!;
  const won = seg.multiplierX100 > 0;
  const payoutMinor = won ? Math.round((input.stakeMinor * seg.multiplierX100) / 100) : 0;
  const roundId = `wheel-${randomUUID().slice(0, 10)}`;
  const integrityHash = makeHash(`${roundId}:${input.risk}:${segmentIndex}:${input.stakeMinor}`);

  recordArcadeRound({
    roundId,
    modelId: "wheel",
    mode: input.risk,
    stakeMinor: input.stakeMinor,
    payoutMinor,
    won,
    multiplierLabel: seg.label,
    integrityHash,
  });

  return {
    roundId,
    segmentIndex,
    segmentLabel: seg.label,
    multiplierX100: seg.multiplierX100,
    payoutMinor,
    won,
    tier: seg.tier,
  };
}

export function spinJackpotRound(input: { stakeMinor: number; chosenGroupId: string }) {
  const chosenGroup = JACKPOT_GROUPS.find((g) => g.id === input.chosenGroupId);
  if (!chosenGroup) {
    throw new ArcadeValidationError("Grupo selecionado inválido para o Anel Jackpot.");
  }

  const riskDecision = evaluateRiskBeforeRound({
    modelId: "jackpot",
    mode: chosenGroup.id,
    stakeMinor: input.stakeMinor,
  });
  if (!riskDecision.allowed) {
    throw new ArcadeValidationError(riskDecision.reason, riskDecision.status);
  }

  const roll = randomInt(0, 100);
  let acc = 0;
  let winningGroup = JACKPOT_GROUPS[0]!;
  for (const g of JACKPOT_GROUPS) {
    acc += g.sharePct;
    if (roll < acc) {
      winningGroup = g;
      break;
    }
  }

  const won = winningGroup.id === chosenGroup.id;
  const multX100 = won ? (JACKPOT_MULTIPLIER_X100[chosenGroup.id] ?? 320) : 0;
  const payoutMinor = won ? Math.round((input.stakeMinor * multX100) / 100) : 0;
  const roundId = `jackpot-${randomUUID().slice(0, 10)}`;
  const integrityHash = makeHash(`${roundId}:${roll}:${winningGroup.id}:${chosenGroup.id}:${input.stakeMinor}`);

  recordArcadeRound({
    roundId,
    modelId: "jackpot",
    mode: chosenGroup.id,
    stakeMinor: input.stakeMinor,
    payoutMinor,
    won,
    multiplierLabel: `${(multX100 / 100).toFixed(2).replace(".", ",")}×`,
    integrityHash,
  });

  return {
    roundId,
    winningGroupId: winningGroup.id,
    winningLabel: winningGroup.label,
    winningSharePct: winningGroup.sharePct,
    roll,
    won,
    multiplierX100: multX100,
    payoutMinor,
  };
}

function drawWeighted343Symbol<T extends string>(strip: readonly T[]): T {
  return strip[randomInt(0, strip.length)]!;
}

function spinFortune343Round(opts: {
  modelId: "obsidian_bull" | "lunar_rabbit";
  highModeLabel: string;
  idPrefix: string;
  strip: readonly string[];
  symbolById: Record<string, Fortune343SymbolMeta>;
  wildId: string;
  stakeMinor: number;
}) {
  const goldenForgeTriggered = randomInt(0, 100) < 15;
  const riskDecision = evaluateRiskBeforeRound({
    modelId: opts.modelId,
    mode: goldenForgeTriggered ? opts.highModeLabel : "GRID_343",
    stakeMinor: opts.stakeMinor,
  });
  if (!riskDecision.allowed) {
    throw new ArcadeValidationError(riskDecision.reason, riskDecision.status);
  }

  let columns: Fortune343Columns;
  if (goldenForgeTriggered) {
    const mirrorCol: readonly [string, string, string] = [
      drawWeighted343Symbol(opts.strip),
      drawWeighted343Symbol(opts.strip),
      drawWeighted343Symbol(opts.strip),
    ];
    const guaranteedRowSym = mirrorCol[1]!;
    columns = [
      mirrorCol,
      [drawWeighted343Symbol(opts.strip), guaranteedRowSym, drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip)],
      [...mirrorCol] as [string, string, string],
    ];
  } else {
    columns = [
      [drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip)],
      [drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip)],
      [drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip), drawWeighted343Symbol(opts.strip)],
    ];
  }

  const evalResult =
    opts.modelId === "obsidian_bull"
      ? evaluateObsidianBullGrid(columns as unknown as ObsidianBullColumns)
      : evaluate343Grid(columns, opts.symbolById, opts.wildId);
  const won = evalResult.totalMultiplierX100 > 0;
  const payoutMinor = won ? Math.round((opts.stakeMinor * evalResult.totalMultiplierX100) / 100) : 0;
  const roundId = `${opts.idPrefix}-${randomUUID().slice(0, 10)}`;
  const integrityHash = makeHash(
    `${roundId}:${columns.map((c) => c.join(",")).join("|")}:${evalResult.totalMultiplierX100}:${opts.stakeMinor}`,
  );
  const multiplierLabel = `${(evalResult.totalMultiplierX100 / 100).toFixed(2).replace(".", ",")}×`;

  recordArcadeRound({
    roundId,
    modelId: opts.modelId,
    mode: goldenForgeTriggered ? opts.highModeLabel : "GRID_343",
    stakeMinor: opts.stakeMinor,
    payoutMinor,
    won,
    multiplierLabel,
    integrityHash,
  });

  return {
    roundId,
    columns,
    winningLines: evalResult.winningLines,
    highlightedKeys: evalResult.highlightedKeys,
    goldenForgeTriggered,
    fullBoardBonus: evalResult.fullBoardBonus,
    multiplierX100: evalResult.totalMultiplierX100,
    payoutMinor,
    won,
    integrityHash,
  };
}

export function spinObsidianBullRound(input: { stakeMinor: number }) {
  return spinFortune343Round({
    modelId: "obsidian_bull",
    highModeLabel: "FORJA_DOURADA",
    idPrefix: "bull",
    strip: WEIGHTED_REEL_STRIP as readonly ObsidianSymbolId[],
    symbolById: {},
    wildId: "guardian_wild",
    stakeMinor: input.stakeMinor,
  });
}

export function spinLunarRabbitRound(input: { stakeMinor: number }) {
  return spinFortune343Round({
    modelId: "lunar_rabbit",
    highModeLabel: "LUA_DOURADA",
    idPrefix: "rabbit",
    strip: LUNAR_RABBIT_WEIGHTED_REEL_STRIP,
    symbolById: LUNAR_RABBIT_SYMBOL_BY_ID,
    wildId: "rabbit_wild",
    stakeMinor: input.stakeMinor,
  });
}

export function spinImperialTigerRound(input: { stakeMinor: number }) {
  const outcome = generateTigerSpinOutcome((min, max) => randomInt(min, max));
  const mode = outcome.respinTriggered
    ? "TIGRE_RESPIN"
    : outcome.x10Multiplier
      ? "MULTIPLICADOR_X10"
      : "GRID_3X3";

  const riskDecision = evaluateRiskBeforeRound({
    modelId: "imperial_tiger",
    mode,
    stakeMinor: input.stakeMinor,
  });
  if (!riskDecision.allowed) {
    throw new ArcadeValidationError(riskDecision.reason, riskDecision.status);
  }

  const won = outcome.totalMultiplierX100 > 0;
  const payoutMinor = won ? Math.round((input.stakeMinor * outcome.totalMultiplierX100) / 100) : 0;
  const roundId = `tiger-${randomUUID().slice(0, 10)}`;
  const integrityHash = makeHash(
    `${roundId}:${outcome.columns.map((c) => c.join(",")).join("|")}:${outcome.totalMultiplierX100}:${input.stakeMinor}`,
  );
  const multiplierLabel = `${(outcome.totalMultiplierX100 / 100).toFixed(2).replace(".", ",")}×`;

  recordArcadeRound({
    roundId,
    modelId: "imperial_tiger",
    mode,
    stakeMinor: input.stakeMinor,
    payoutMinor,
    won,
    multiplierLabel,
    integrityHash,
  });

  return {
    roundId,
    columns: outcome.columns,
    winningLines: outcome.winningLines,
    highlightedKeys: outcome.highlightedKeys,
    respinTriggered: outcome.respinTriggered,
    respinTargetSymbol: outcome.respinTargetSymbol,
    respinSteps: outcome.respinSteps,
    x10Multiplier: outcome.x10Multiplier,
    baseMultiplierX100: outcome.baseMultiplierX100,
    multiplierX100: outcome.totalMultiplierX100,
    payoutMinor,
    won,
    integrityHash,
  };
}
