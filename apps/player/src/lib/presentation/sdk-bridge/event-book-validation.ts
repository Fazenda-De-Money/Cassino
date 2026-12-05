import { CATALOG_V1_MODELS } from "../catalog-v1";
import {
  CANONICAL_VISUAL_OP_KINDS,
  type EventBookV1,
  type PresentationModelId,
} from "./contracts";

export interface EventBookValidationResult {
  valid: boolean;
  errors: string[];
  book?: EventBookV1;
}

const VALID_MODELS = new Set<PresentationModelId>(["roulette_eu", "slots_3x1", "dice", "coinflip"]);
const ALLOWED_ROOT_KEYS = new Set([
  "schema_version",
  "book_id",
  "synthetic",
  "real_money_enabled",
  "experimental_only",
  "currency",
  "currency_decimals",
  "rounding_policy",
  "model",
  "presentation",
  "authoritative_summary",
  "playback",
  "ops",
]);
const EXPECTED_BUNDLES: Record<PresentationModelId, readonly string[]> = {
  roulette_eu: ["core-zero-roulette-pixi-v1", "core-zero-roulette-svg-v1"],
  slots_3x1: ["core-zero-slots3x1-pixi-v1", "core-zero-slots3x1-svg-v1"],
  dice: ["core-zero-dice-svg-v1"],
  coinflip: ["core-zero-coin-svg-v1"],
};

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function hasForbiddenKeysOrNull(node: unknown, depth = 0): boolean {
  if (depth > 16 || node === null) return true;
  if (typeof node !== "object") return false;
  if (Array.isArray(node)) {
    return node.some((item) => hasForbiddenKeysOrNull(item, depth + 1));
  }
  const obj = node as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") return true;
    if (/secret|token|password|private_key|api_key|raw_seed/i.test(key)) return true;
    if (hasForbiddenKeysOrNull(obj[key], depth + 1)) return true;
  }
  return false;
}

export function formatFcredMinor(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "0,00 FCRED";
  const value = BigInt(minor);
  const integer = Number(value / 100n);
  const decimals = (value % 100n).toString().padStart(2, "0");
  return `${integer.toLocaleString("pt-BR")},${decimals} FCRED`;
}

export function validateEventBookV1(raw: unknown): EventBookValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || hasForbiddenKeysOrNull(raw)) {
    return { valid: false, errors: ["Payload EventBook ausente, nulo ou inseguro."] };
  }
  const unknownRoot = Object.keys(raw as Record<string, unknown>).filter((k) => !ALLOWED_ROOT_KEYS.has(k));
  if (unknownRoot.length > 0) {
    errors.push(`Propriedade desconhecida na raiz do EventBook: ${unknownRoot[0]}.`);
  }

  const b = raw as Partial<EventBookV1>;
  if (b.schema_version !== "event-book-v1") errors.push("schema_version divergente de event-book-v1.");
  if (b.synthetic !== true) errors.push("Somente fixtures sintéticas (synthetic=true) são permitidas.");
  if (b.real_money_enabled !== false) errors.push("real_money_enabled deve ser false.");
  if (b.experimental_only !== true) errors.push("experimental_only deve ser true.");
  if (b.currency !== "FCRED" || b.currency_decimals !== 2 || b.rounding_policy !== "HALF_EVEN") {
    errors.push("Moeda/política de arredondamento incompatível com FCRED HALF_EVEN.");
  }

  const modelId = b.model?.model_id;
  if (!b.model || !modelId || !VALID_MODELS.has(modelId)) {
    errors.push("Modelo não autorizado no EventBook.");
  } else {
    const spec = CATALOG_V1_MODELS[modelId];
    if (b.model.spec_digest !== spec.spec_digest) {
      errors.push(`spec_digest incompatível para ${modelId}.`);
    }
    if (b.model.math_version !== spec.math_version || b.model.model_version_tag !== "v1.0.0" || b.model.presentation_version !== "1.0.0") {
      errors.push("Versão de modelo/apresentação incompatível com v1.");
    }
    if (!spec.allowedModes.includes(b.model.mode)) {
      errors.push(`Modo não permitido pelo catálogo: ${b.model.mode}.`);
    }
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
    if (modelId && VALID_MODELS.has(modelId) && !EXPECTED_BUNDLES[modelId].includes(pres.asset_bundle_id)) {
      errors.push(`asset_bundle_id não autorizado: ${pres.asset_bundle_id}.`);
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
    } else {
      const payoutBig = (BigInt(s.stake_minor) * BigInt(s.multiplier_num)) / BigInt(s.multiplier_den);
      if (payoutBig !== BigInt(s.payout_minor)) {
        errors.push("Falha na integridade matemática: payout_minor não confere com multiplicador.");
      }
      const g = gcdBigInt(BigInt(s.multiplier_num), BigInt(s.multiplier_den));
      const expectedRational =
        s.multiplier_num === 0
          ? "0/1"
          : `${(BigInt(s.multiplier_num) / g).toString()}/${(BigInt(s.multiplier_den) / g).toString()}`;
      if (s.multiplier_rational !== expectedRational) {
        errors.push(`multiplier_rational esperado ${expectedRational}, recebido ${s.multiplier_rational}.`);
      }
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

  return errors.length === 0 ? { valid: true, errors: [], book: b as EventBookV1 } : { valid: false, errors };
}
