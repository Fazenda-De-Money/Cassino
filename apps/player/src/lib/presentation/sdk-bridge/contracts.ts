/**
 * Espelho fiel dos contratos do Terminal 2 (`@core-zero/consumer-lab@0.1.0`, 05A.1).
 * Preparado para substituição 1:1 quando o pacote versionado da missão 06B estiver disponível.
 */

export type PresentationModelId = "roulette_eu" | "slots_3x1" | "dice" | "coinflip";
export type ModelCategory = "roulette" | "slots" | "dice" | "coinflip";
export type SceneProfile = "european_roulette" | "slots_3x1" | "dice_d6" | "coin_toss";
export type RendererKind = "pixi_webgl" | "svg_dom";
export type FallbackRendererKind = "svg_dom" | "text_summary";
export type ReducedMotionAction = "skip" | "instant_fade";
export type SlotSymbol = "SEVEN" | "DIAMOND" | "BELL" | "BAR" | "LEMON" | "CHERRY";
export type RouletteColor = "GREEN" | "RED" | "BLACK";
export type PayoutTier = "no_win" | "standard_win" | "high_win";
export type DataSourceTag = "SYNTHETIC_FIXTURE";

export const CANONICAL_VISUAL_OP_KINDS = [
  "stage_prepare",
  "motion_start",
  "reveal_result",
  "highlight_outcome",
  "payout_banner",
  "round_complete",
] as const;

export type CanonicalVisualOpKind = (typeof CANONICAL_VISUAL_OP_KINDS)[number];
export type FinalState = "COMPLETED_DISPLAY" | "CANCELLED_BEFORE_REVEAL" | "INTERRUPTED_FINALIZED";

export const ConsumerState = {
  IDLE: "IDLE",
  VALIDATING: "VALIDATING",
  PREPARING: "PREPARING",
  PLAYING: "PLAYING",
  REVEALING: "REVEALING",
  COMPLETED: "COMPLETED",
  PAUSED: "PAUSED",
  INTERRUPTED: "INTERRUPTED",
  CANCELLED: "CANCELLED",
  ERROR: "ERROR",
} as const;

export type ConsumerState = (typeof ConsumerState)[keyof typeof ConsumerState];
export type VisualPresentationState =
  | "IDLE"
  | "PREPARING"
  | "PLAYING"
  | "REVEALING"
  | "COMPLETED"
  | "PAUSED"
  | "CANCELLED"
  | "ERROR";

export const ALLOWED_TRANSITIONS: Readonly<Record<ConsumerState, readonly ConsumerState[]>> = {
  IDLE: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  VALIDATING: [ConsumerState.PREPARING, ConsumerState.CANCELLED, ConsumerState.ERROR],
  PREPARING: [
    ConsumerState.PLAYING,
    ConsumerState.REVEALING,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  PLAYING: [
    ConsumerState.REVEALING,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  REVEALING: [
    ConsumerState.COMPLETED,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.ERROR,
  ],
  PAUSED: [
    ConsumerState.PREPARING,
    ConsumerState.PLAYING,
    ConsumerState.REVEALING,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  COMPLETED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  INTERRUPTED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  CANCELLED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  ERROR: [ConsumerState.IDLE, ConsumerState.VALIDATING],
};

export interface StagePrepareOp {
  readonly seq: 0;
  readonly kind: "stage_prepare";
  readonly bet_params: Record<string, string | number>;
  readonly initial_phase: "IDLE";
}

export interface MotionStartOp {
  readonly seq: 1;
  readonly kind: "motion_start";
  readonly animation_key: string;
  readonly target_duration_ms: number;
  readonly skippable: true;
  readonly reduced_motion_action: ReducedMotionAction;
}

export interface RevealResultPayloadMap {
  european_roulette: { readonly pocket: number; readonly color: RouletteColor };
  slots_3x1: {
    reel_stops: [number, number, number];
    symbols: [SlotSymbol, SlotSymbol, SlotSymbol];
  };
  dice_d6: { readonly dice_face: 1 | 2 | 3 | 4 | 5 | 6 };
  coin_toss: { readonly face: "CARA" | "COROA"; readonly draw_index: 0 | 1 };
}

export interface RevealResultOp<P extends SceneProfile = SceneProfile> {
  readonly seq: 2;
  readonly kind: "reveal_result";
  readonly scene_profile: P;
  readonly payload: RevealResultPayloadMap[P];
  readonly accessible_text: string;
}

export interface HighlightOutcomeOp {
  readonly seq: 3;
  readonly kind: "highlight_outcome";
  readonly won: boolean;
  readonly rule_id: string;
  readonly multiplier_num: number;
  readonly multiplier_den: number;
  readonly targets: readonly string[];
}

export interface PayoutBannerOp {
  readonly seq: 4;
  readonly kind: "payout_banner";
  readonly stake_minor: number;
  readonly payout_minor: number;
  readonly multiplier_rational: string;
  readonly tier: PayoutTier;
}

export interface RoundCompleteOp {
  readonly seq: 5;
  readonly kind: "round_complete";
  readonly authoritative_hash: string;
  readonly final_state: FinalState;
  readonly can_reset_idle: boolean;
}

export type VisualOpV1 =
  | StagePrepareOp
  | MotionStartOp
  | RevealResultOp
  | HighlightOutcomeOp
  | PayoutBannerOp
  | RoundCompleteOp;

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

export interface PresentationSpec {
  readonly renderer_kind: RendererKind;
  readonly fallback_renderer: FallbackRendererKind;
  readonly scene_profile: SceneProfile;
  readonly asset_bundle_id: string;
  readonly max_fps_options: readonly number[];
  readonly accessibility: {
    readonly min_touch_target_px: number;
    readonly prefers_reduced_motion_supported: boolean;
    readonly non_webgl_fallback: string;
    readonly aria_live_announcement: boolean;
    readonly color_only_meaning_avoided: boolean;
    readonly audio_required: boolean;
  };
}

export interface EventBookV1 {
  readonly schema_version: "event-book-v1";
  readonly book_id: string;
  readonly synthetic: boolean;
  readonly real_money_enabled: false;
  readonly experimental_only: true;
  readonly currency: "FCRED";
  readonly currency_decimals: 2;
  readonly rounding_policy: "HALF_EVEN";
  readonly model: {
    readonly model_id: PresentationModelId;
    readonly category: ModelCategory | string;
    readonly math_version: string;
    readonly model_version_tag: string;
    readonly presentation_version: string;
    readonly spec_digest: string;
    readonly mode: string;
  };
  readonly presentation: PresentationSpec;
  readonly authoritative_summary: AuthoritativeSummary;
  readonly playback: {
    readonly allow_skip: boolean;
    readonly reduced_motion_policy: "skip_motion_to_reveal";
    readonly max_duration_ms: number;
    readonly replayable: boolean;
    readonly interruption_policy: "snap_to_authoritative_final";
    readonly cancellation_policy: "abort_if_pre_reveal_else_snap_final";
    readonly restart_policy: "idempotent_replay_readonly";
  };
  readonly ops: [StagePrepareOp, MotionStartOp, RevealResultOp, HighlightOutcomeOp, PayoutBannerOp, RoundCompleteOp];
}

export interface MotionDispatchPayload {
  readonly op: Readonly<MotionStartOp>;
  readonly effectiveDurationMs: number;
  readonly reducedMotionApplied: boolean;
}

export interface PayoutBannerViewModel {
  readonly op: Readonly<PayoutBannerOp>;
  readonly stakeDisplay: string;
  readonly payoutDisplay: string;
  readonly multiplierRational: string;
  readonly won: boolean;
  readonly neutralEducationalSummary: string;
  readonly noNearMissEnforced: true;
  readonly noAutoplayEnforced: true;
}

export interface OpDispatchTarget {
  onStagePrepare(op: Readonly<StagePrepareOp>, book: Readonly<EventBookV1>): Promise<void> | void;
  onMotionStart(ctx: Readonly<MotionDispatchPayload>, book: Readonly<EventBookV1>): Promise<void> | void;
  onRevealResult(op: Readonly<RevealResultOp>, book: Readonly<EventBookV1>): Promise<void> | void;
  onHighlightOutcome(op: Readonly<HighlightOutcomeOp>, book: Readonly<EventBookV1>): Promise<void> | void;
  onPayoutBanner(vm: Readonly<PayoutBannerViewModel>, book: Readonly<EventBookV1>): Promise<void> | void;
  onRoundComplete(op: Readonly<RoundCompleteOp>, summary: Readonly<AuthoritativeSummary>, book: Readonly<EventBookV1>): Promise<void> | void;
}

export interface MountContext {
  readonly sceneProfile: SceneProfile;
  readonly reducedMotion: boolean;
  readonly minTouchTargetPx: number;
  readonly assetBundleId: string;
}

export interface AdapterResourceUsage {
  readonly activeTextures: number;
  readonly activeTickers: number;
  readonly activeNodes: number;
  readonly disposed: boolean;
  readonly disposeCalls: number;
}

export interface StageSnapshot {
  readonly adapterName: string;
  readonly adapterKind: "test" | "svg_dom" | "pixi_webgl";
  readonly sceneProfile: SceneProfile | null;
  readonly phase: string;
  readonly reducedMotion: boolean;
  readonly ariaLiveText: string;
  readonly highlightTargets: readonly string[];
  readonly payoutBanner: Readonly<PayoutBannerViewModel> | null;
  readonly authoritativeSummary: Readonly<AuthoritativeSummary> | null;
  readonly cancelledPreReveal: boolean;
  readonly interruptedFinalized: boolean;
}

export interface RendererAdapter extends OpDispatchTarget {
  readonly adapterName: string;
  readonly adapterKind: "test" | "svg_dom" | "pixi_webgl";
  supports(spec: Readonly<PresentationSpec>): boolean;
  mount(ctx: Readonly<MountContext>): Promise<void> | void;
  onCancel(reason: string, preReveal: boolean, summary: Readonly<AuthoritativeSummary>): Promise<void> | void;
  onInterrupt(reason: string, summary: Readonly<AuthoritativeSummary>): Promise<void> | void;
  dispose(): Promise<void> | void;
  getResourceUsage(): AdapterResourceUsage;
  getSnapshot(): StageSnapshot;
}

export interface SVGAdapter extends RendererAdapter {
  readonly adapterKind: "svg_dom";
  renderSvgMarkup(): string;
}

export interface DOMAdapter extends RendererAdapter {
  readonly adapterKind: "svg_dom";
  renderAccessibleAnnouncement(): string;
}

export interface PixiAdapter extends RendererAdapter {
  readonly adapterKind: "pixi_webgl";
  readonly webglContextLost: boolean;
  simulateContextLoss(): void;
}

export interface PresentationResult {
  readonly status: "COMPLETED" | "CANCELLED" | "INTERRUPTED" | "SUPERSEDED" | "ERROR";
  readonly finalConsumerState: ConsumerState;
  readonly adapterUsed: string;
  readonly usedFallback: boolean;
  readonly replayed: boolean;
  readonly opsExecuted: readonly CanonicalVisualOpKind[];
  readonly authoritativeSummary: Readonly<AuthoritativeSummary> | null;
  readonly book: Readonly<EventBookV1> | null;
  readonly errorMessage?: string;
}

export interface ConsumerResourceStats {
  readonly state: ConsumerState;
  readonly disposed: boolean;
  readonly activeTimers: number;
  readonly activeStateListeners: number;
  readonly primaryAdapter: AdapterResourceUsage;
  readonly fallbackAdapter: AdapterResourceUsage | null;
}
