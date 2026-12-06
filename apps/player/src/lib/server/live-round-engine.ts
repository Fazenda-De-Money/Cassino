import "server-only";

import { createHash, randomInt, randomUUID } from "node:crypto";
import {
  DEFAULT_SLOT_STRIP,
  LIMBO_TARGET_X100,
  MODEL_PROFILES,
  PLINKO_MULTIPLIERS_X100,
  computeExactPayoutBigInt,
  computePayoutTier,
  formatReducedRational,
  rouletteColor,
  type PlinkoStep,
  type SlotSymbol,
} from "@core-zero/consumer-lab";
import { validateEducationalParams } from "@/lib/presentation/catalog-v1";
import type { EventBookV1, PresentationModelId } from "@/lib/presentation/event-book-types";
import { validateEventBookV1 } from "@/lib/presentation/validate-event-book";

export interface LiveRoundRequest {
  modelId: PresentationModelId;
  mode: string;
  stakeMinor: number;
  target?: number;
  choice?: "CARA" | "COROA";
}

export class LiveRoundValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LiveRoundValidationError";
  }
}

interface ResolvedOutcome {
  betParams: Record<string, unknown>;
  payload: Record<string, unknown>;
  accessibleText: string;
  won: boolean;
  label: string;
  value: string;
  multNum: number;
  targets: string[];
  targetDurationMs: number;
  maxDurationMs: number;
}

function evalSlotsPaytable(symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol]): { label: string; multNum: number } {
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
    if (s === "CHERRY") cherries += 1;
  }
  if (cherries === 2) return { label: "DOUBLE_CHERRY", multNum: 125 };
  return { label: "NO_WIN", multNum: 0 };
}

function resolveModelOutcome(req: LiveRoundRequest): ResolvedOutcome {
  const { modelId, mode, target, choice } = req;

  if (modelId === "roulette_eu") {
    const pocket = randomInt(0, 37);
    const color = rouletteColor(pocket);
    const value = `${pocket}:${color}`;
    let won = false;
    let multWin = 0;
    const betParams: Record<string, unknown> = { mode };

    if (mode === "STRAIGHT") {
      betParams.number = target;
      won = pocket === target;
      multWin = 3600;
    } else if (mode === "RED") {
      won = color === "RED";
      multWin = 200;
    } else if (mode === "BLACK") {
      won = color === "BLACK";
      multWin = 200;
    } else if (mode === "EVEN") {
      won = pocket !== 0 && pocket % 2 === 0;
      multWin = 200;
    } else if (mode === "ODD") {
      won = pocket % 2 === 1;
      multWin = 200;
    } else if (mode === "DOZEN_1") {
      won = pocket >= 1 && pocket <= 12;
      multWin = 300;
    } else if (mode === "DOZEN_2") {
      won = pocket >= 13 && pocket <= 24;
      multWin = 300;
    } else if (mode === "DOZEN_3") {
      won = pocket >= 25 && pocket <= 36;
      multWin = 300;
    }

    const multNum = won ? multWin : 0;
    const rational = formatReducedRational(multNum, 100);
    return {
      betParams,
      payload: { pocket, color },
      accessibleText: won
        ? `Roleta Europeia: casa ${pocket} ${color}. Vitória no modo ${mode} (${rational}).`
        : `Roleta Europeia: casa ${pocket} ${color}. Sem retorno no modo ${mode}.`,
      won,
      label: won ? `WIN_${mode}` : "LOSS",
      value,
      multNum,
      targets: [`pocket:${pocket}`, `zone:${mode}`],
      targetDurationMs: 2100,
      maxDurationMs: 3800,
    };
  }

  if (modelId === "slots_3x1") {
    const stops: [number, number, number] = [randomInt(0, 32), randomInt(0, 32), randomInt(0, 32)];
    const symbols: [SlotSymbol, SlotSymbol, SlotSymbol] = [
      DEFAULT_SLOT_STRIP[stops[0]]!,
      DEFAULT_SLOT_STRIP[stops[1]]!,
      DEFAULT_SLOT_STRIP[stops[2]]!,
    ];
    const evaluated = evalSlotsPaytable(symbols);
    const won = evaluated.multNum > 0;
    const rational = formatReducedRational(evaluated.multNum, 100);
    return {
      betParams: { mode: "STANDARD" },
      payload: { reel_stops: stops, symbols },
      accessibleText: won
        ? `Cilindros 3x1: ${symbols.join(" | ")}. Combinação ${evaluated.label} (${rational}).`
        : `Cilindros 3x1: ${symbols.join(" | ")}. Sem combinação premiada.`,
      won,
      label: evaluated.label,
      value: symbols.join("|"),
      multNum: evaluated.multNum,
      targets: ["reel:0", "reel:1", "reel:2"],
      targetDurationMs: 1400,
      maxDurationMs: 2800,
    };
  }

  if (modelId === "dice") {
    const diceFace = randomInt(1, 7);
    const betParams: Record<string, unknown> = { mode };
    let won = false;
    let multWin = 0;

    if (mode === "EXACT") {
      betParams.target = target;
      won = diceFace === target;
      multWin = 576;
    } else if (mode === "HIGH") {
      won = diceFace >= 4;
      multWin = 192;
    } else if (mode === "LOW") {
      won = diceFace <= 3;
      multWin = 192;
    } else if (mode === "OVER_4") {
      won = diceFace >= 5;
      multWin = 288;
    }

    const multNum = won ? multWin : 0;
    const rational = formatReducedRational(multNum, 100);
    return {
      betParams,
      payload: { dice_face: diceFace },
      accessibleText: won
        ? `Dado D6: face ${diceFace} no modo ${mode}. Vitória (${rational}).`
        : `Dado D6: face ${diceFace} no modo ${mode}. Condição não atendida.`,
      won,
      label: won ? `WIN_${mode}` : "LOSS",
      value: String(diceFace),
      multNum,
      targets: [`mode:${mode}`, `face:${diceFace}`],
      targetDurationMs: 950,
      maxDurationMs: 2400,
    };
  }

  if (modelId === "coinflip") {
    const drawIndex = randomInt(0, 2);
    const face = drawIndex === 0 ? "CARA" : "COROA";
    const chosen = choice === "COROA" ? "COROA" : "CARA";
    const won = face === chosen;
    const multNum = won ? 196 : 0;
    return {
      betParams: { mode: "STANDARD", choice: chosen },
      payload: { face, draw_index: drawIndex },
      accessibleText: won
        ? `Cara ou Coroa: resultado ${face} correspondeu a ${chosen}. Vitória (49/25).`
        : `Cara ou Coroa: resultado ${face} divergiu de ${chosen}.`,
      won,
      label: won ? "WIN_MATCH" : "LOSS",
      value: face,
      multNum,
      targets: [`face:${face}`, `choice:${chosen}`],
      targetDurationMs: 900,
      maxDurationMs: 2200,
    };
  }

  if (modelId === "plinko") {
    const riskMode = (mode === "LOW" || mode === "MEDIUM" || mode === "HIGH" ? mode : "MEDIUM") as
      | "LOW"
      | "MEDIUM"
      | "HIGH";
    const path: PlinkoStep[] = [];
    let bucket = 0;
    for (let i = 0; i < 8; i += 1) {
      const bit = randomInt(0, 2);
      if (bit === 1) {
        path.push("R");
        bucket += 1;
      } else {
        path.push("L");
      }
    }
    const multNum = PLINKO_MULTIPLIERS_X100[riskMode][bucket] ?? 0;
    const won = multNum > 0;
    const rational = formatReducedRational(multNum, 100);
    return {
      betParams: { mode: riskMode },
      payload: { path, bucket },
      accessibleText: won
        ? `Plinko ${riskMode}: cesto ${bucket} (${path.join("")}). Retorno ${rational}.`
        : `Plinko ${riskMode}: cesto ${bucket} (${path.join("")}). Sem ganho.`,
      won,
      label: won ? `${riskMode}_BUCKET_${bucket}` : "NO_WIN",
      value: `${bucket}:${path.join("")}`,
      multNum,
      targets: [`bucket:${bucket}`, `mode:${riskMode}`],
      targetDurationMs: 1450,
      maxDurationMs: 3000,
    };
  }

  // limbo
  const roll = randomInt(0, 10000);
  const resultX100 = roll < 9600 ? Math.floor(960000 / (roll + 1)) : 100;
  const targetX100 = LIMBO_TARGET_X100[mode] ?? 200;
  const won = resultX100 >= targetX100;
  const multNum = won ? targetX100 : 0;
  const rational = formatReducedRational(multNum, 100);
  return {
    betParams: { mode },
    payload: { roll, result_x100: resultX100, target_x100: targetX100 },
    accessibleText: won
      ? `Limbo ${mode}: multiplicador ${(resultX100 / 100).toFixed(2)}x atingiu alvo ${(targetX100 / 100).toFixed(2)}x (${rational}).`
      : `Limbo ${mode}: multiplicador ${(resultX100 / 100).toFixed(2)}x abaixo do alvo ${(targetX100 / 100).toFixed(2)}x.`,
    won,
    label: won ? `WIN_${mode}` : "LOSS",
    value: `${roll}:${resultX100}`,
    multNum,
    targets: [`target:${targetX100}`, `result:${resultX100}`],
    targetDurationMs: 1050,
    maxDurationMs: 2500,
  };
}

export function playLiveRound(req: LiveRoundRequest): EventBookV1 {
  const check = validateEducationalParams(req.modelId, {
    mode: req.mode,
    stakeMinor: req.stakeMinor,
    target: req.target,
    choice: req.choice,
  });
  if (!check.valid) {
    throw new LiveRoundValidationError(check.errors[0] ?? "Parâmetros inválidos para a rodada.");
  }

  const profile = MODEL_PROFILES[req.modelId];
  const resolved = resolveModelOutcome(req);
  const multDen = 100;
  const payoutMinor = computeExactPayoutBigInt(req.stakeMinor, resolved.multNum, multDen);
  const multiplierRational = formatReducedRational(resolved.multNum, multDen);
  const tier = computePayoutTier(resolved.won, resolved.multNum, multDen);
  const roundId = `live-${req.modelId}-${randomUUID().slice(0, 8)}`;
  const hashHex = createHash("sha256")
    .update(`${roundId}:${req.modelId}:${req.mode}:${req.stakeMinor}:${resolved.value}`)
    .digest("hex")
    .slice(0, 32);
  const integrityHash = `live-${hashHex}`;

  const rawBook: EventBookV1 = {
    schema_version: "event-book-v1",
    book_id: `book-${roundId}`,
    synthetic: true,
    real_money_enabled: false,
    experimental_only: true,
    currency: "FCRED",
    currency_decimals: 2,
    rounding_policy: "HALF_EVEN",
    model: {
      model_id: req.modelId,
      category: profile.category,
      math_version: "1.0.0",
      model_version_tag: "v1.0.0",
      presentation_version: "1.0.0",
      spec_digest: profile.specDigest,
      mode: req.mode,
    },
    presentation: {
      renderer_kind: profile.defaultRendererKind,
      fallback_renderer: profile.defaultFallbackRenderer,
      scene_profile: profile.sceneProfile,
      asset_bundle_id: profile.assetBundleId,
      max_fps_options: [30, 60],
      accessibility: {
        min_touch_target_px: 44,
        prefers_reduced_motion_supported: true,
        non_webgl_fallback: "svg_dom",
        aria_live_announcement: true,
        color_only_meaning_avoided: true,
        audio_required: false,
      },
    },
    authoritative_summary: {
      round_id: roundId,
      won: resolved.won,
      label: resolved.label,
      value: resolved.value,
      stake_minor: req.stakeMinor,
      payout_minor: payoutMinor,
      multiplier_num: resolved.multNum,
      multiplier_den: multDen,
      multiplier_rational: multiplierRational,
      outcome_integrity_hash: integrityHash,
    },
    playback: {
      allow_skip: true,
      reduced_motion_policy: "skip_motion_to_reveal",
      max_duration_ms: resolved.maxDurationMs,
      replayable: true,
      interruption_policy: "snap_to_authoritative_final",
      cancellation_policy: "abort_if_pre_reveal_else_snap_final",
      restart_policy: "idempotent_replay_readonly",
    },
    ops: [
      {
        seq: 0,
        kind: "stage_prepare",
        bet_params: resolved.betParams,
        initial_phase: "IDLE",
      },
      {
        seq: 1,
        kind: "motion_start",
        animation_key: profile.animationKey,
        target_duration_ms: resolved.targetDurationMs,
        skippable: true,
        reduced_motion_action: "skip",
      },
      {
        seq: 2,
        kind: "reveal_result",
        scene_profile: profile.sceneProfile,
        payload: resolved.payload as unknown as EventBookV1["ops"][2]["payload"],
        accessible_text: resolved.accessibleText,
      },
      {
        seq: 3,
        kind: "highlight_outcome",
        won: resolved.won,
        rule_id: resolved.label,
        multiplier_num: resolved.multNum,
        multiplier_den: multDen,
        targets: resolved.targets,
      },
      {
        seq: 4,
        kind: "payout_banner",
        stake_minor: req.stakeMinor,
        payout_minor: payoutMinor,
        multiplier_rational: multiplierRational,
        tier,
      },
      {
        seq: 5,
        kind: "round_complete",
        authoritative_hash: integrityHash,
        final_state: "COMPLETED_DISPLAY",
        can_reset_idle: true,
      },
    ],
  };

  const validated = validateEventBookV1(rawBook);
  if (!validated.valid || !validated.book) {
    throw new Error(`EventBook gerado falhou validação interna: ${validated.errors.join("; ")}`);
  }
  return validated.book;
}
