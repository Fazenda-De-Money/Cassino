import {
  ALLOWED_FINAL_STATES,
  CANONICAL_OP_COUNT,
  CANONICAL_OP_ORDER,
  CURRENCY,
  CURRENCY_DECIMALS,
  MATH_VERSION,
  MAX_DURATION_CAP_MS,
  MIN_MAX_DURATION_MS,
  MIN_MOTION_MS,
  MIN_TOUCH_TARGET_PX,
  MODEL_PROFILES,
  MODEL_VERSION_TAG,
  PRESENTATION_VERSION,
  ROUNDING_POLICY,
  SCHEMA_VERSION,
} from "./constants.ts";
import {
  ConsumerError,
  ConsumerErrorCode,
  deepFreezeClone,
  failValidation,
} from "./errors.ts";
import type { ValidationResult } from "./errors.ts";
import {
  checkTextSafety,
  computeExactPayoutBigInt,
  computePayoutTier,
  formatReducedRational,
  validateModelOutcomeParity,
} from "./semantic-models.ts";
import type { StructuralValidator } from "./structural.ts";
import type {
  EventBook,
  HighlightOutcomeOp,
  MotionStartOp,
  OpKind,
  PayoutBannerOp,
  RevealResultOp,
  RoundCompleteOp,
  StagePrepareOp,
} from "./types.ts";

function validateMetaAndPresentation(book: EventBook): void {
  if (book.schema_version !== SCHEMA_VERSION) {
    throw new ConsumerError(ConsumerErrorCode.INCOMPATIBLE_VERSION, `schema_version invalido: ${book.schema_version}`);
  }
  if (book.book_id.trim().length === 0) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "book_id vazio");
  }
  checkTextSafety("book_id", book.book_id);
  if (book.real_money_enabled || !book.experimental_only) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, "real_money_enabled deve ser false e experimental_only true");
  }
  if (
    book.currency !== CURRENCY ||
    book.currency_decimals !== CURRENCY_DECIMALS ||
    book.rounding_policy !== ROUNDING_POLICY
  ) {
    throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, "politica de moeda/arredondamento invalida");
  }

  const profile = MODEL_PROFILES[book.model.model_id];
  if (!profile) {
    throw new ConsumerError(ConsumerErrorCode.UNSUPPORTED_MODEL, `modelo nao suportado: ${String(book.model.model_id)}`);
  }
  if (book.model.category !== profile.category) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `category ${book.model.category} != ${profile.category}`);
  }
  if (
    book.model.math_version !== MATH_VERSION ||
    book.model.model_version_tag !== MODEL_VERSION_TAG ||
    book.model.presentation_version !== PRESENTATION_VERSION
  ) {
    throw new ConsumerError(ConsumerErrorCode.INCOMPATIBLE_VERSION, "versao de modelo/apresentacao incompativel com v1");
  }
  if (book.model.spec_digest !== profile.specDigest) {
    throw new ConsumerError(ConsumerErrorCode.SPEC_DIGEST_MISMATCH, `spec_digest incompativel para ${profile.modelId}`);
  }
  if (!profile.allowedModes.includes(book.model.mode)) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `mode ${book.model.mode} nao permitido para ${profile.modelId}`);
  }

  const p = book.presentation;
  if (p.scene_profile !== profile.sceneProfile) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `scene_profile ${p.scene_profile} != ${profile.sceneProfile}`);
  }
  if (p.renderer_kind === "pixi_webgl" && p.fallback_renderer !== "svg_dom") {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "pixi_webgl exige fallback_renderer=svg_dom");
  }
  if (p.asset_bundle_id !== profile.assetBundleId && p.asset_bundle_id !== profile.simplifiedAssetBundleId) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `asset_bundle_id nao confiavel: ${p.asset_bundle_id}`);
  }
  const a = p.accessibility;
  if (
    a.min_touch_target_px < MIN_TOUCH_TARGET_PX ||
    !a.prefers_reduced_motion_supported ||
    !a.aria_live_announcement ||
    !a.color_only_meaning_avoided ||
    a.audio_required
  ) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, "flags de acessibilidade D9/V1 violadas");
  }
}

function validateSummaryAndPlayback(book: EventBook): void {
  const s = book.authoritative_summary;
  const profile = MODEL_PROFILES[book.model.model_id];
  if (s.round_id.trim().length === 0 || s.label.trim().length === 0 || s.value.trim().length === 0) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "round_id/label/value vazios em authoritative_summary");
  }
  checkTextSafety("round_id", s.round_id);
  checkTextSafety("label", s.label);
  checkTextSafety("value", s.value);
  checkTextSafety("outcome_integrity_hash", s.outcome_integrity_hash);

  if (s.stake_minor > profile.maxStakeMinor) {
    throw new ConsumerError(
      ConsumerErrorCode.SEMANTIC_VIOLATION,
      `stake_minor ${s.stake_minor} excede teto do modelo (${profile.maxStakeMinor})`,
    );
  }
  const expectedPayout = computeExactPayoutBigInt(s.stake_minor, s.multiplier_num, s.multiplier_den);
  if (s.payout_minor !== expectedPayout) {
    throw new ConsumerError(
      ConsumerErrorCode.PAYOUT_MISMATCH,
      `payout_minor ${s.payout_minor} != esperado ${expectedPayout}`,
    );
  }
  const rational = formatReducedRational(s.multiplier_num, s.multiplier_den);
  if (s.multiplier_rational !== rational) {
    throw new ConsumerError(
      ConsumerErrorCode.SEMANTIC_VIOLATION,
      `multiplier_rational nao irredutivel: ${s.multiplier_rational} (esperado ${rational})`,
    );
  }
  if (s.won !== (s.payout_minor > 0 && s.multiplier_num > 0)) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "flag won inconsistente com payout_minor");
  }

  const pb = book.playback;
  if (pb.max_duration_ms < MIN_MAX_DURATION_MS || pb.max_duration_ms > MAX_DURATION_CAP_MS) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `max_duration_ms fora do intervalo: ${pb.max_duration_ms}`);
  }
}

function validateOpsSequenceAndBinding(book: EventBook): void {
  if (book.ops.length < CANONICAL_OP_COUNT) {
    throw new ConsumerError(
      ConsumerErrorCode.INCOMPLETE_BOOK,
      `EventBook incompleto: esperado ${CANONICAL_OP_COUNT} ops, recebido ${book.ops.length}`,
    );
  }
  if (book.ops.length !== CANONICAL_OP_COUNT) {
    throw new ConsumerError(
      ConsumerErrorCode.SEQUENCE_ERROR,
      `esperadas exatamente ${CANONICAL_OP_COUNT} ops canonicas, recebido ${book.ops.length}`,
    );
  }

  const seenKinds = new Set<OpKind>();
  const seenSeqs = new Set<number>();
  for (let i = 0; i < book.ops.length; i++) {
    const op = book.ops[i]!;
    if (seenKinds.has(op.kind)) {
      throw new ConsumerError(ConsumerErrorCode.DUPLICATE_OP, `operacao duplicada: ${op.kind}`);
    }
    seenKinds.add(op.kind);

    if (seenSeqs.has(op.seq) || op.seq !== i) {
      throw new ConsumerError(ConsumerErrorCode.SEQUENCE_ERROR, `seq invalido/nao contiguo ${op.seq} no indice ${i}`);
    }
    seenSeqs.add(op.seq);

    const expectedKind = CANONICAL_OP_ORDER[i];
    if (op.kind !== expectedKind) {
      throw new ConsumerError(ConsumerErrorCode.SEQUENCE_ERROR, `ops[${i}].kind=${op.kind} != esperado ${expectedKind}`);
    }
  }

  const prep = book.ops[0] as StagePrepareOp;
  const mot = book.ops[1] as MotionStartOp;
  const rev = book.ops[2] as RevealResultOp;
  const hl = book.ops[3] as HighlightOutcomeOp;
  const pb = book.ops[4] as PayoutBannerOp;
  const rc = book.ops[5] as RoundCompleteOp;

  if (prep.initial_phase !== "IDLE") {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `stage_prepare.initial_phase invalido: ${prep.initial_phase}`);
  }
  if (
    mot.target_duration_ms < MIN_MOTION_MS ||
    mot.target_duration_ms > MAX_DURATION_CAP_MS ||
    mot.target_duration_ms > book.playback.max_duration_ms
  ) {
    throw new ConsumerError(ConsumerErrorCode.SEMANTIC_VIOLATION, `target_duration_ms invalido: ${mot.target_duration_ms}`);
  }
  if (rev.scene_profile !== book.presentation.scene_profile || rev.accessible_text.trim().length === 0) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "reveal_result scene_profile ou accessible_text invalido");
  }
  checkTextSafety("accessible_text", rev.accessible_text);

  validateModelOutcomeParity(book, prep.bet_params, rev.payload);

  const s = book.authoritative_summary;
  if (
    hl.won !== s.won ||
    hl.rule_id !== s.label ||
    hl.multiplier_num !== s.multiplier_num ||
    hl.multiplier_den !== s.multiplier_den
  ) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "highlight_outcome diverge de authoritative_summary");
  }
  for (const target of hl.targets) {
    if (target.trim().length === 0) {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "target vazio em highlight_outcome");
    }
  }

  const expectedTier = computePayoutTier(s.won, s.multiplier_num, s.multiplier_den);
  if (
    pb.stake_minor !== s.stake_minor ||
    pb.payout_minor !== s.payout_minor ||
    pb.multiplier_rational !== s.multiplier_rational ||
    pb.tier !== expectedTier
  ) {
    throw new ConsumerError(ConsumerErrorCode.PAYOUT_MISMATCH, "payout_banner diverge de authoritative_summary");
  }

  if (rc.authoritative_hash !== s.outcome_integrity_hash) {
    throw new ConsumerError(ConsumerErrorCode.OUTCOME_DIVERGENCE, "round_complete.authoritative_hash diverge do resumo");
  }
  if (!ALLOWED_FINAL_STATES.includes(rc.final_state)) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `final_state invalido: ${String(rc.final_state)}`);
  }
}

/**
 * Executa a Camada B semântica sobre EventBook já estruturalmente validado,
 * devolvendo cópia profundamente congelada (zero mutação de entrada).
 */
export function validateEventBookSemantics(book: EventBook): ValidationResult<Readonly<EventBook>> {
  try {
    const frozen = deepFreezeClone(book);
    validateMetaAndPresentation(frozen);
    validateSummaryAndPlayback(frozen);
    validateOpsSequenceAndBinding(frozen);
    return { ok: true, value: frozen };
  } catch (err) {
    if (err instanceof ConsumerError) {
      return { ok: false, error: err };
    }
    return failValidation(ConsumerErrorCode.SEMANTIC_VIOLATION, err instanceof Error ? err.message : "erro semantico");
  }
}

/**
 * Pipeline completo de borda: Parsing estrito + Camada A (AJV strict) + Camada B (Semântica).
 */
export function validateRawOrParsedEventBook(
  input: unknown,
  structuralValidator: StructuralValidator,
): ValidationResult<Readonly<EventBook>> {
  const stepA = structuralValidator.validateStructure(input);
  if (!stepA.ok) {
    return stepA;
  }
  return validateEventBookSemantics(stepA.value);
}
