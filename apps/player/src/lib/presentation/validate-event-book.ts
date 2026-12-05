import {
  CANONICAL_VISUAL_OP_KINDS,
  type EventBookV1,
  type PresentationModelId,
} from "./event-book-types";

export interface EventBookValidationResult {
  valid: boolean;
  errors: string[];
  book?: EventBookV1;
}

const VALID_MODELS = new Set<PresentationModelId>(["roulette_eu", "slots_3x1", "dice", "coinflip"]);

export function formatFcredMinor(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "0,00 FCRED";
  const integer = Math.floor(minor / 100);
  const decimals = String(minor % 100).padStart(2, "0");
  return `${integer.toLocaleString("pt-BR")},${decimals} FCRED`;
}

export function validateEventBookV1(raw: unknown): EventBookValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { valid: false, errors: ["Payload EventBook ausente ou inválido."] };
  }

  const b = raw as Partial<EventBookV1>;

  if (b.schema_version !== "event-book-v1") errors.push("schema_version divergente de event-book-v1.");
  if (b.synthetic !== true) errors.push("Somente fixtures sintéticas (synthetic=true) são permitidas.");
  if (b.real_money_enabled !== false) errors.push("real_money_enabled deve ser false.");
  if (b.experimental_only !== true) errors.push("experimental_only deve ser true.");
  if (b.currency !== "FCRED" || b.currency_decimals !== 2 || b.rounding_policy !== "HALF_EVEN") {
    errors.push("Moeda/política de arredondamento incompatível com FCRED HALF_EVEN.");
  }

  if (!b.model || !VALID_MODELS.has(b.model.model_id)) {
    errors.push("Modelo não autorizado no EventBook.");
  }

  const pres = b.presentation;
  if (!pres) {
    errors.push("Bloco presentation ausente.");
  } else {
    if (pres.renderer_kind === "pixi_webgl" && pres.fallback_renderer !== "svg_dom") {
      errors.push("PixiJS exige fallback_renderer=svg_dom.");
    }
    if (pres.renderer_kind === "svg_dom" && pres.fallback_renderer !== "text_summary") {
      errors.push("SVG/DOM exige fallback_renderer=text_summary.");
    }
    if (!pres.accessibility?.aria_live_announcement) errors.push("aria_live_announcement obrigatório.");
    if (pres.accessibility?.audio_required !== false) errors.push("audio_required deve ser false.");
    if ((pres.accessibility?.min_touch_target_px ?? 0) < 44) errors.push("min_touch_target_px < 44.");
  }

  if (b.playback?.reduced_motion_policy !== "skip_motion_to_reveal") {
    errors.push("reduced_motion_policy deve ser skip_motion_to_reveal.");
  }

  const s = b.authoritative_summary;
  if (!s) {
    errors.push("authoritative_summary ausente.");
  } else {
    const intsOk =
      Number.isSafeInteger(s.stake_minor) &&
      s.stake_minor > 0 &&
      Number.isSafeInteger(s.payout_minor) &&
      s.payout_minor >= 0 &&
      Number.isSafeInteger(s.multiplier_num) &&
      s.multiplier_num >= 0 &&
      Number.isSafeInteger(s.multiplier_den) &&
      s.multiplier_den > 0;
    if (!intsOk) {
      errors.push("Valores financeiros sintéticos fora de faixa safe integer.");
    } else if ((s.stake_minor / s.multiplier_den) * s.multiplier_num !== s.payout_minor) {
      errors.push("Falha na integridade matemática: payout_minor não confere com multiplicador.");
    }
  }

  const ops = b.ops;
  if (!Array.isArray(ops) || ops.length !== CANONICAL_VISUAL_OP_KINDS.length) {
    errors.push("ops deve conter exatamente as 6 operações canônicas.");
  } else {
    ops.forEach((op, idx) => {
      if (!op || op.seq !== idx) errors.push(`Operação fora de sequência em índice ${idx}.`);
      if (op?.kind !== CANONICAL_VISUAL_OP_KINDS[idx]) {
        errors.push(`Tipo de operação inesperado em seq ${idx}: ${String(op?.kind)}.`);
      }
    });

    const reveal = ops[2];
    const highlight = ops[3];
    const banner = ops[4];
    const complete = ops[5];

    if (reveal?.kind === "reveal_result" && pres && reveal.scene_profile !== pres.scene_profile) {
      errors.push("scene_profile de reveal_result diverge da apresentação.");
    }
    if (s && highlight?.kind === "highlight_outcome") {
      if (
        highlight.multiplier_num !== s.multiplier_num ||
        highlight.multiplier_den !== s.multiplier_den ||
        highlight.won !== s.won
      ) {
        errors.push("highlight_outcome diverge do authoritative_summary.");
      }
    }
    if (s && banner?.kind === "payout_banner") {
      if (banner.stake_minor !== s.stake_minor || banner.payout_minor !== s.payout_minor) {
        errors.push("payout_banner diverge de authoritative_summary.");
      }
    }
    if (s && complete?.kind === "round_complete" && complete.authoritative_hash !== s.outcome_integrity_hash) {
      errors.push("Hash final de round_complete diverge de outcome_integrity_hash.");
    }
  }

  return errors.length === 0
    ? { valid: true, errors: [], book: b as EventBookV1 }
    : { valid: false, errors };
}
