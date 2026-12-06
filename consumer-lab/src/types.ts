/**
 * Tipos TypeScript estritos espelhando event-book-v1.schema.json e visual-op-v1.schema.json.
 */

export type ModelId = "coinflip" | "dice" | "roulette_eu" | "slots_3x1" | "plinko" | "limbo";
export type ModelCategory = "coinflip" | "dice" | "roulette" | "slots" | "plinko" | "limbo";
export type SceneProfile =
  | "coin_toss"
  | "dice_d6"
  | "european_roulette"
  | "slots_3x1"
  | "plinko_8"
  | "limbo_target";
export type RendererKind = "svg_dom" | "pixi_webgl";
export type FallbackRenderer = "text_summary" | "svg_dom";
export type ReducedMotionAction = "skip" | "instant_fade";
export type SlotSymbol = "SEVEN" | "DIAMOND" | "BELL" | "BAR" | "LEMON" | "CHERRY";
export type RouletteColor = "GREEN" | "RED" | "BLACK";
export type PayoutTier = "no_win" | "standard_win" | "high_win";

export type OpKind =
  | "stage_prepare"
  | "motion_start"
  | "reveal_result"
  | "highlight_outcome"
  | "payout_banner"
  | "round_complete";

export type FinalState =
  | "COMPLETED_DISPLAY"
  | "CANCELLED_BEFORE_REVEAL"
  | "INTERRUPTED_FINALIZED";

export interface ModelDescriptor {
  readonly model_id: ModelId;
  readonly category: ModelCategory;
  readonly math_version: string;
  readonly model_version_tag: string;
  readonly presentation_version: string;
  readonly spec_digest: string;
  readonly mode: string;
}

export interface AccessibilitySpec {
  readonly min_touch_target_px: number;
  readonly prefers_reduced_motion_supported: true;
  readonly non_webgl_fallback: FallbackRenderer;
  readonly aria_live_announcement: true;
  readonly color_only_meaning_avoided: true;
  readonly audio_required: false;
}

export interface PresentationSpec {
  readonly renderer_kind: RendererKind;
  readonly fallback_renderer: FallbackRenderer;
  readonly scene_profile: SceneProfile;
  readonly asset_bundle_id: string;
  readonly max_fps_options: readonly (30 | 60)[];
  readonly accessibility: AccessibilitySpec;
}

export interface AuthoritativeSummary {
  readonly round_id: string;
  readonly won: boolean;
  readonly label: string;
  readonly value: string;
  readonly stake_minor: number;
  readonly payout_minor: number;
  readonly multiplier_num: number;
  readonly multiplier_den: number;
  readonly multiplier_rational: string;
  readonly outcome_integrity_hash: string;
}

export interface PlaybackSpec {
  readonly allow_skip: boolean;
  readonly reduced_motion_policy: "skip_motion_to_reveal";
  readonly max_duration_ms: number;
  readonly replayable: boolean;
  readonly interruption_policy: "snap_to_authoritative_final";
  readonly cancellation_policy: "abort_if_pre_reveal_else_snap_final";
  readonly restart_policy: "idempotent_replay_readonly";
}

export interface BetParams {
  readonly mode?: string;
  readonly choice?: "CARA" | "COROA";
  readonly target?: number;
  readonly number?: number;
}

export interface StagePrepareOp {
  readonly seq: number;
  readonly kind: "stage_prepare";
  readonly bet_params: BetParams;
  readonly initial_phase: "IDLE";
}

export interface MotionStartOp {
  readonly seq: number;
  readonly kind: "motion_start";
  readonly animation_key: string;
  readonly target_duration_ms: number;
  readonly skippable: true;
  readonly reduced_motion_action: ReducedMotionAction;
}

export interface CoinTossPayload {
  readonly face: "CARA" | "COROA";
  readonly draw_index: number;
}

export interface DiceD6Payload {
  readonly dice_face: number;
}

export interface EuropeanRoulettePayload {
  readonly pocket: number;
  readonly color: RouletteColor;
}

export interface Slots3x1Payload {
  readonly reel_stops: readonly [number, number, number];
  readonly symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol];
}

export type PlinkoStep = "L" | "R";

export interface Plinko8Payload {
  readonly path: readonly [
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
    PlinkoStep,
  ];
  readonly bucket: number;
}

export interface LimboTargetPayload {
  readonly roll: number;
  readonly result_x100: number;
  readonly target_x100: number;
}

export type RevealPayload =
  | CoinTossPayload
  | DiceD6Payload
  | EuropeanRoulettePayload
  | Slots3x1Payload
  | Plinko8Payload
  | LimboTargetPayload;

export interface RevealResultOp {
  readonly seq: number;
  readonly kind: "reveal_result";
  readonly scene_profile: SceneProfile;
  readonly payload: RevealPayload;
  readonly accessible_text: string;
}

export interface HighlightOutcomeOp {
  readonly seq: number;
  readonly kind: "highlight_outcome";
  readonly won: boolean;
  readonly rule_id: string;
  readonly multiplier_num: number;
  readonly multiplier_den: number;
  readonly targets: readonly string[];
}

export interface PayoutBannerOp {
  readonly seq: number;
  readonly kind: "payout_banner";
  readonly stake_minor: number;
  readonly payout_minor: number;
  readonly multiplier_rational: string;
  readonly tier: PayoutTier;
}

export interface RoundCompleteOp {
  readonly seq: number;
  readonly kind: "round_complete";
  readonly authoritative_hash: string;
  readonly final_state: FinalState;
  readonly can_reset_idle: boolean;
}

export type VisualOp =
  | StagePrepareOp
  | MotionStartOp
  | RevealResultOp
  | HighlightOutcomeOp
  | PayoutBannerOp
  | RoundCompleteOp;

export interface EventBook {
  readonly schema_version: "event-book-v1";
  readonly book_id: string;
  readonly synthetic: boolean;
  readonly real_money_enabled: false;
  readonly experimental_only: true;
  readonly currency: "FCRED";
  readonly currency_decimals: 2;
  readonly rounding_policy: "HALF_EVEN";
  readonly model: ModelDescriptor;
  readonly presentation: PresentationSpec;
  readonly authoritative_summary: AuthoritativeSummary;
  readonly playback: PlaybackSpec;
  readonly ops: readonly VisualOp[];
}
