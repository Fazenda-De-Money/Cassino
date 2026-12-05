export type PresentationModelId = "roulette_eu" | "slots_3x1" | "dice" | "coinflip";

export type VisualPresentationState =
  | "IDLE"
  | "PREPARING"
  | "PLAYING"
  | "REVEALING"
  | "COMPLETED"
  | "PAUSED"
  | "CANCELLED"
  | "ERROR";

export type DataSourceTag = "SYNTHETIC_FIXTURE";

export type RendererKind = "pixi_webgl" | "svg_dom";
export type FallbackRendererKind = "svg_dom" | "text_summary";
export type SceneProfile = "european_roulette" | "slots_3x1" | "dice_d6" | "coin_toss";

export const CANONICAL_VISUAL_OP_KINDS = [
  "stage_prepare",
  "motion_start",
  "reveal_result",
  "highlight_outcome",
  "payout_banner",
  "round_complete",
] as const;

export type CanonicalVisualOpKind = (typeof CANONICAL_VISUAL_OP_KINDS)[number];

export interface StagePrepareOp {
  seq: 0;
  kind: "stage_prepare";
  bet_params: Record<string, string | number>;
  initial_phase: "IDLE";
}

export interface MotionStartOp {
  seq: 1;
  kind: "motion_start";
  animation_key: string;
  target_duration_ms: number;
  skippable: boolean;
  reduced_motion_action: "skip";
}

export interface RevealResultPayloadMap {
  european_roulette: { pocket: number; color: "RED" | "BLACK" | "GREEN" };
  slots_3x1: {
    reel_stops: [number, number, number];
    symbols: [SlotSymbol, SlotSymbol, SlotSymbol];
  };
  dice_d6: { dice_face: 1 | 2 | 3 | 4 | 5 | 6 };
  coin_toss: { face: "CARA" | "COROA"; draw_index: 0 | 1 };
}

export type SlotSymbol = "SEVEN" | "DIAMOND" | "BELL" | "BAR" | "LEMON" | "CHERRY";

export interface RevealResultOp<P extends SceneProfile = SceneProfile> {
  seq: 2;
  kind: "reveal_result";
  scene_profile: P;
  payload: RevealResultPayloadMap[P];
  accessible_text: string;
}

export interface HighlightOutcomeOp {
  seq: 3;
  kind: "highlight_outcome";
  won: boolean;
  rule_id: string;
  multiplier_num: number;
  multiplier_den: number;
  targets: string[];
}

export interface PayoutBannerOp {
  seq: 4;
  kind: "payout_banner";
  stake_minor: number;
  payout_minor: number;
  multiplier_rational: string;
  tier: "no_win" | "standard_win" | "high_win";
}

export interface RoundCompleteOp {
  seq: 5;
  kind: "round_complete";
  authoritative_hash: string;
  final_state: "COMPLETED_DISPLAY";
  can_reset_idle: boolean;
}

export type VisualOpV1 =
  | StagePrepareOp
  | MotionStartOp
  | RevealResultOp
  | HighlightOutcomeOp
  | PayoutBannerOp
  | RoundCompleteOp;

export interface EventBookV1 {
  schema_version: "event-book-v1";
  book_id: string;
  synthetic: true;
  real_money_enabled: false;
  experimental_only: true;
  currency: "FCRED";
  currency_decimals: 2;
  rounding_policy: "HALF_EVEN";
  model: {
    model_id: PresentationModelId;
    category: string;
    math_version: string;
    model_version_tag: string;
    presentation_version: string;
    spec_digest: string;
    mode: string;
  };
  presentation: {
    renderer_kind: RendererKind;
    fallback_renderer: FallbackRendererKind;
    scene_profile: SceneProfile;
    asset_bundle_id: string;
    max_fps_options: number[];
    accessibility: {
      min_touch_target_px: number;
      prefers_reduced_motion_supported: boolean;
      non_webgl_fallback: string;
      aria_live_announcement: boolean;
      color_only_meaning_avoided: boolean;
      audio_required: boolean;
    };
  };
  authoritative_summary: {
    round_id: string;
    won: boolean;
    label: string;
    value: string;
    stake_minor: number;
    payout_minor: number;
    multiplier_num: number;
    multiplier_den: number;
    multiplier_rational: string;
    outcome_integrity_hash: string;
  };
  playback: {
    allow_skip: boolean;
    reduced_motion_policy: "skip_motion_to_reveal";
    max_duration_ms: number;
    replayable: boolean;
    interruption_policy: "snap_to_authoritative_final";
    cancellation_policy: "abort_if_pre_reveal_else_snap_final";
    restart_policy: "idempotent_replay_readonly";
  };
  ops: [StagePrepareOp, MotionStartOp, RevealResultOp, HighlightOutcomeOp, PayoutBannerOp, RoundCompleteOp];
}
