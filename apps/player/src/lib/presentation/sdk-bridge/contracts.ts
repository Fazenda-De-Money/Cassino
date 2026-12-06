/**
 * Bridge fino de tipos sobre o pacote oficial `@core-zero/consumer-lab@0.2.0` (T2, 06B).
 * Preserva aliases leves para compatibilidade dos componentes Esmeralda Clássica no T4.
 */

export {
  ALLOWED_FINAL_STATES,
  ALLOWED_TRANSITIONS,
  CANONICAL_OP_COUNT,
  CANONICAL_OP_ORDER,
  ConsumerError,
  ConsumerErrorCode,
  ConsumerState,
  ControlledClock,
  PresentationConsumer,
  ReferenceDOMSVGAdapter,
  StagePresentationSession,
  SystemClock,
  VisualOpDispatcher,
  buildNeutralPayoutBannerViewModel,
  createStagePresentationSession,
  deepFreezeClone,
  failValidation,
  parseRawEventBookJSON,
  scanObjectSecurity,
  validateRawOrParsedEventBook,
  type AdapterResourceUsage,
  type AuthoritativeSummary,
  type Clock,
  type ConsumerResourceStats,
  type DiceD6Payload,
  type DOMAdapter,
  type EuropeanRoulettePayload,
  type FallbackReason as SdkFallbackReason,
  type FinalState,
  type HighlightOutcomeOp,
  type ModelCategory,
  type ModelId,
  type MotionDispatchPayload,
  type MotionStartOp,
  type MountContext,
  type OpDispatchTarget,
  type OpKind,
  type PayoutBannerOp,
  type PayoutBannerViewModel,
  type PayoutTier,
  type PixiAdapter,
  type PresentationResult,
  type PresentationSpec,
  type ReducedMotionAction,
  type RendererAdapter,
  type RendererKind,
  type RevealPayload,
  type RevealResultOp,
  type RouletteColor,
  type RoundCompleteOp,
  type SceneProfile,
  type CoinTossPayload,
  type LimboTargetPayload,
  type Plinko8Payload,
  type PlinkoStep,
  type SlotSymbol,
  type Slots3x1Payload,
  type StagePrepareOp,
  type StagePresentationSessionOptions,
  type StagePresentationViewModel,
  type StageSnapshot,
  type StructuralValidator,
  type SVGAdapter,
  type ValidationResult,
  type VisualOp,
} from "@core-zero/consumer-lab";

import {
  CANONICAL_OP_ORDER,
  type CoinTossPayload,
  type LimboTargetPayload,
  type Plinko8Payload,
  type DiceD6Payload,
  type EuropeanRoulettePayload,
  type EventBook as SdkEventBook,
  type FallbackRenderer as SdkFallbackRenderer,
  type HighlightOutcomeOp,
  type ModelId,
  type MotionStartOp,
  type OpKind,
  type PayoutBannerOp,
  type RevealResultOp,
  type RoundCompleteOp,
  type Slots3x1Payload,
  type StagePrepareOp,
} from "@core-zero/consumer-lab";

export interface RevealResultPayloadMap {
  european_roulette: EuropeanRoulettePayload;
  slots_3x1: Slots3x1Payload;
  dice_d6: DiceD6Payload;
  coin_toss: CoinTossPayload;
  plinko_8: Plinko8Payload;
  limbo_target: LimboTargetPayload;
}

export type DataSourceTag = "SYNTHETIC_FIXTURE";
export type PresentationModelId = ModelId;
export type CanonicalVisualOpKind = OpKind;
export type FallbackRendererKind = SdkFallbackRenderer;
export const CANONICAL_VISUAL_OP_KINDS = CANONICAL_OP_ORDER;

export type VisualPresentationState =
  | "IDLE"
  | "PREPARING"
  | "PLAYING"
  | "REVEALING"
  | "COMPLETED"
  | "PAUSED"
  | "CANCELLED"
  | "ERROR";

export type VisualOpV1 =
  | StagePrepareOp
  | MotionStartOp
  | RevealResultOp
  | HighlightOutcomeOp
  | PayoutBannerOp
  | RoundCompleteOp;

export type EventBookV1 = Omit<SdkEventBook, "ops"> & {
  readonly ops: readonly [
    StagePrepareOp,
    MotionStartOp,
    RevealResultOp,
    HighlightOutcomeOp,
    PayoutBannerOp,
    RoundCompleteOp,
  ];
};
