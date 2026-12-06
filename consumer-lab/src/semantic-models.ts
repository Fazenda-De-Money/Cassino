import {
  DEFAULT_SLOT_STRIP,
  FORBIDDEN_FIAT_TOKENS,
  FORBIDDEN_SECRET_SUBSTRINGS,
  LIMBO_TARGET_X100,
  MAX_JS_SAFE_INT,
  MAX_STAKE_SCHEMA,
  MIN_STAKE_MINOR,
  PLINKO_MULTIPLIERS_X100,
  ROULETTE_RED_POCKETS,
} from "./constants.ts";
import { ConsumerError, ConsumerErrorCode } from "./errors.ts";
import type {
  BetParams,
  CoinTossPayload,
  DiceD6Payload,
  EuropeanRoulettePayload,
  EventBook,
  LimboTargetPayload,
  PayoutTier,
  Plinko8Payload,
  RevealPayload,
  RouletteColor,
  Slots3x1Payload,
} from "./types.ts";

const MAX_SAFE_BIGINT = BigInt(MAX_JS_SAFE_INT);

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

export function formatReducedRational(num: number, den: number): string {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num < 0 || den <= 0) {
    throw new ConsumerError(ConsumerErrorCode.NUMERIC_SAFETY, `multiplicador invalido: ${num}/${den}`);
  }
  if (num === 0) {
    return "0/1";
  }
  const bn = BigInt(num);
  const bd = BigInt(den);
  const g = gcdBigInt(bn, bd);
  return `${bn / g}/${bd / g}`;
}

export function computeExactPayoutBigInt(stakeMinor: number, multNum: number, multDen: number): number {
  if (
    !Number.isSafeInteger(stakeMinor) ||
    stakeMinor < MIN_STAKE_MINOR ||
    stakeMinor > MAX_STAKE_SCHEMA ||
    stakeMinor % MIN_STAKE_MINOR !== 0
  ) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `stake_minor invalido: ${stakeMinor}`);
  }
  if (
    !Number.isSafeInteger(multNum) ||
    !Number.isSafeInteger(multDen) ||
    multNum < 0 ||
    multDen <= 0
  ) {
    throw new ConsumerError(ConsumerErrorCode.NUMERIC_SAFETY, `multiplicador invalido: ${multNum}/${multDen}`);
  }
  if (multNum === 0) {
    return 0;
  }
  const stake = BigInt(stakeMinor);
  const num = BigInt(multNum);
  const den = BigInt(multDen);
  if (stake % den !== 0n) {
    throw new ConsumerError(ConsumerErrorCode.PAYOUT_MISMATCH, `stake ${stakeMinor} nao divisivel por ${multDen}`);
  }
  const payout = (stake / den) * num;
  if (payout < 0n || payout > MAX_SAFE_BIGINT) {
    throw new ConsumerError(ConsumerErrorCode.NUMERIC_SAFETY, `payout_minor ${payout} excede MAX_SAFE_INTEGER`);
  }
  return Number(payout);
}

export function computePayoutTier(won: boolean, multNum: number, multDen: number): PayoutTier {
  if (!won || multNum <= 0 || multDen <= 0) {
    return "no_win";
  }
  if (BigInt(multNum) >= 5n * BigInt(multDen)) {
    return "high_win";
  }
  return "standard_win";
}

export function rouletteColor(pocket: number): RouletteColor {
  if (pocket === 0) {
    return "GREEN";
  }
  return ROULETTE_RED_POCKETS.has(pocket) ? "RED" : "BLACK";
}

export function checkTextSafety(field: string, val: string): void {
  for (let i = 0; i < val.length; i++) {
    const code = val.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `caractere de controle proibido em ${field}`);
    }
  }
  const lower = val.toLowerCase();
  for (const pat of FORBIDDEN_SECRET_SUBSTRINGS) {
    if (lower.includes(pat)) {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `marcador de segredo proibido em ${field}`);
    }
  }
  const tokens = val.split(/[^A-Za-z0-9]+/);
  for (const tok of tokens) {
    if (tok && FORBIDDEN_FIAT_TOKENS.has(tok)) {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `unidade/moeda proibida ${tok} em ${field}`);
    }
  }
}

function checkOutcomeConsistency(
  book: EventBook,
  expectedWon: boolean,
  expectedLabel: string,
  expectedNum: number,
  expectedDen: number,
): void {
  const s = book.authoritative_summary;
  if (
    s.won !== expectedWon ||
    s.label !== expectedLabel ||
    s.multiplier_num !== expectedNum ||
    s.multiplier_den !== expectedDen
  ) {
    throw new ConsumerError(
      ConsumerErrorCode.OUTCOME_DIVERGENCE,
      `divergencia entre payload e resumo autoritativo: recebido (won=${s.won}, label=${s.label}, ${s.multiplier_num}/${s.multiplier_den}), esperado (won=${expectedWon}, label=${expectedLabel}, ${expectedNum}/${expectedDen})`,
    );
  }
}

function resolveBetMode(mode: string, betParams: BetParams): string {
  const bpMode = betParams.mode === undefined || betParams.mode === "" ? mode : betParams.mode;
  if (bpMode !== mode) {
    throw new ConsumerError(
      ConsumerErrorCode.OUTCOME_DIVERGENCE,
      `bet_params.mode (${bpMode}) diverge de model.mode (${mode})`,
    );
  }
  return bpMode;
}

function evalSlotsPaytable(symbols: readonly string[]): { label: string; multNum: number } {
  if (symbols[0] === symbols[1] && symbols[1] === symbols[2]) {
    switch (symbols[0]) {
      case "SEVEN":
        return { label: "TRIPLE_SEVEN", multNum: 80000 };
      case "DIAMOND":
        return { label: "TRIPLE_DIAMOND", multNum: 10000 };
      case "BELL":
        return { label: "TRIPLE_BELL", multNum: 5000 };
      case "BAR":
        return { label: "TRIPLE_BAR", multNum: 2000 };
      case "LEMON":
        return { label: "TRIPLE_LEMON", multNum: 1000 };
      case "CHERRY":
        return { label: "TRIPLE_CHERRY", multNum: 400 };
    }
  }
  let cherries = 0;
  for (const s of symbols) {
    if (s === "CHERRY") {
      cherries++;
    }
  }
  if (cherries === 2) {
    return { label: "DOUBLE_CHERRY", multNum: 125 };
  }
  return { label: "NO_WIN", multNum: 0 };
}

export function validateModelOutcomeParity(
  book: EventBook,
  betParams: BetParams,
  payload: RevealPayload,
): void {
  const modelId = book.model.model_id;
  const mode = book.model.mode;
  const value = book.authoritative_summary.value;
  resolveBetMode(mode, betParams);

  if (modelId === "coinflip") {
    const p = payload as CoinTossPayload;
    if (mode !== "STANDARD" || betParams.target !== undefined || betParams.number !== undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "coinflip aceita apenas mode=STANDARD e choice");
    }
    if (betParams.choice !== "CARA" && betParams.choice !== "COROA") {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "coinflip requer bet_params.choice CARA ou COROA");
    }
    if (p.face !== value || (p.face === "CARA" ? 0 : 1) !== p.draw_index) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "coin_toss payload diverge de summary.value/draw_index");
    }
    const won = p.face === betParams.choice;
    checkOutcomeConsistency(book, won, won ? "WIN_MATCH" : "LOSS", won ? 196 : 0, 100);
    return;
  }

  if (modelId === "dice") {
    const p = payload as DiceD6Payload;
    if (betParams.choice !== undefined || betParams.number !== undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "dice rejeita choice e number");
    }
    if (!Number.isSafeInteger(p.dice_face) || p.dice_face < 1 || p.dice_face > 6 || String(p.dice_face) !== value) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "dice_d6 payload diverge de summary.value");
    }
    let won = false;
    let multWin = 0;
    if (mode === "EXACT") {
      if (betParams.target === undefined || betParams.target < 1 || betParams.target > 6) {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "dice EXACT requer target 1..6");
      }
      won = p.dice_face === betParams.target;
      multWin = 576;
    } else if (mode === "HIGH" || mode === "LOW" || mode === "OVER_4") {
      if (betParams.target !== undefined) {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `dice ${mode} rejeita target`);
      }
      won = mode === "HIGH" ? p.dice_face >= 4 : mode === "LOW" ? p.dice_face <= 3 : p.dice_face >= 5;
      multWin = mode === "OVER_4" ? 288 : 192;
    } else {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `modo dice nao suportado: ${mode}`);
    }
    checkOutcomeConsistency(book, won, won ? `WIN_${mode}` : "LOSS", won ? multWin : 0, 100);
    return;
  }

  if (modelId === "roulette_eu") {
    const p = payload as EuropeanRoulettePayload;
    if (betParams.choice !== undefined || betParams.target !== undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "roulette_eu rejeita choice e target");
    }
    const expectedColor = rouletteColor(p.pocket);
    if (p.color !== expectedColor || `${p.pocket}:${p.color}` !== value) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "european_roulette payload diverge de cor/summary.value");
    }
    let won = false;
    let multWin = 0;
    if (mode === "STRAIGHT") {
      if (betParams.number === undefined || betParams.number < 0 || betParams.number > 36) {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "roulette STRAIGHT requer number 0..36");
      }
      won = p.pocket === betParams.number;
      multWin = 3600;
    } else {
      if (betParams.number !== undefined) {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `roulette ${mode} rejeita number`);
      }
      if (mode === "RED") {
        won = p.color === "RED";
        multWin = 200;
      } else if (mode === "BLACK") {
        won = p.color === "BLACK";
        multWin = 200;
      } else if (mode === "EVEN") {
        won = p.pocket !== 0 && p.pocket % 2 === 0;
        multWin = 200;
      } else if (mode === "ODD") {
        won = p.pocket % 2 === 1;
        multWin = 200;
      } else if (mode === "DOZEN_1") {
        won = p.pocket >= 1 && p.pocket <= 12;
        multWin = 300;
      } else if (mode === "DOZEN_2") {
        won = p.pocket >= 13 && p.pocket <= 24;
        multWin = 300;
      } else if (mode === "DOZEN_3") {
        won = p.pocket >= 25 && p.pocket <= 36;
        multWin = 300;
      } else {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `modo roulette nao suportado: ${mode}`);
      }
    }
    checkOutcomeConsistency(book, won, won ? `WIN_${mode}` : "LOSS", won ? multWin : 0, 100);
    return;
  }

  if (modelId === "plinko") {
    const p = payload as Plinko8Payload;
    if (betParams.choice !== undefined || betParams.target !== undefined || betParams.number !== undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "plinko rejeita choice, target e number");
    }
    const mults = PLINKO_MULTIPLIERS_X100[mode as "LOW" | "MEDIUM" | "HIGH"];
    if (!mults) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `modo plinko nao suportado: ${mode}`);
    }
    if (!Array.isArray(p.path) || p.path.length !== 8 || !Number.isSafeInteger(p.bucket) || p.bucket < 0 || p.bucket > 8) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "plinko_8 payload invalido");
    }
    let rCount = 0;
    for (const step of p.path) {
      if (step !== "L" && step !== "R") {
        throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `passo plinko invalido: ${String(step)}`);
      }
      if (step === "R") {
        rCount++;
      }
    }
    if (rCount !== p.bucket || `${p.bucket}:${p.path.join("")}` !== value) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "plinko_8 payload diverge de bucket/path/value");
    }
    const multNum = mults[p.bucket]!;
    const won = multNum > 0;
    checkOutcomeConsistency(book, won, won ? `${mode}_BUCKET_${p.bucket}` : "NO_WIN", multNum, 100);
    return;
  }

  if (modelId === "limbo") {
    const p = payload as LimboTargetPayload;
    if (betParams.choice !== undefined || betParams.target !== undefined || betParams.number !== undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "limbo rejeita choice, target e number");
    }
    const targetX100 = LIMBO_TARGET_X100[mode];
    if (targetX100 === undefined) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `modo limbo nao suportado: ${mode}`);
    }
    if (
      !Number.isSafeInteger(p.roll) ||
      p.roll < 0 ||
      p.roll > 9999 ||
      p.target_x100 !== targetX100
    ) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "limbo_target roll/target_x100 invalido");
    }
    const expectedResult = p.roll < 9600 ? Math.floor(960000 / (p.roll + 1)) : 100;
    if (p.result_x100 !== expectedResult || `${p.roll}:${p.result_x100}` !== value) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "limbo_target result_x100 diverge de roll/value");
    }
    const won = expectedResult >= targetX100;
    checkOutcomeConsistency(book, won, won ? `WIN_${mode}` : "LOSS", won ? targetX100 : 0, 100);
    return;
  }

  // slots_3x1
  const p = payload as Slots3x1Payload;
  if (mode !== "STANDARD" || betParams.choice !== undefined || betParams.target !== undefined || betParams.number !== undefined) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "slots_3x1 suporta apenas mode=STANDARD");
  }
  if (p.symbols.length !== 3 || p.reel_stops.length !== 3 || p.symbols.join("|") !== value) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "slots_3x1 payload diverge de summary.value");
  }
  for (let i = 0; i < 3; i++) {
    const stop = p.reel_stops[i];
    const sym = p.symbols[i];
    if (stop === undefined || DEFAULT_SLOT_STRIP[stop] !== sym) {
      throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, `reel_stops[${i}]=${String(stop)} nao corresponde a ${String(sym)}`);
    }
  }
  const evaluated = evalSlotsPaytable(p.symbols);
  checkOutcomeConsistency(book, evaluated.multNum > 0, evaluated.label, evaluated.multNum, 100);
}
