/**
 * Constantes congeladas do contrato EventBook v1 / VisualOp v1 e perfis T1 dos 4 modelos.
 * Mantém paridade 1:1 com core-zero/internal/projector/types.go e profile.go.
 */

export const SCHEMA_VERSION = "event-book-v1" as const;
export const CURRENCY = "FCRED" as const;
export const CURRENCY_DECIMALS = 2 as const;
export const ROUNDING_POLICY = "HALF_EVEN" as const;
export const MATH_VERSION = "1.0.0" as const;
export const MODEL_VERSION_TAG = "v1.0.0" as const;
export const PRESENTATION_VERSION = "1.0.0" as const;

export const MIN_STAKE_MINOR = 100;
export const MAX_STAKE_SCHEMA = 100_000_000;
export const MAX_JS_SAFE_INT = 9_007_199_254_740_991;
export const MIN_TOUCH_TARGET_PX = 44;
export const MIN_MAX_DURATION_MS = 150;
export const MAX_DURATION_CAP_MS = 5000;
export const MIN_MOTION_MS = 1;
export const CANONICAL_OP_COUNT = 6;
export const MAX_OPS_COUNT = 16;
export const MAX_EVENT_BOOK_BYTES = 64 * 1024;
export const MAX_JSON_DEPTH = 16;

export const CANONICAL_OP_ORDER = [
  "stage_prepare",
  "motion_start",
  "reveal_result",
  "highlight_outcome",
  "payout_banner",
  "round_complete",
] as const;

export const ALLOWED_FINAL_STATES = [
  "COMPLETED_DISPLAY",
  "CANCELLED_BEFORE_REVEAL",
  "INTERRUPTED_FINALIZED",
] as const;

export const SLOT_SYMBOLS = [
  "SEVEN",
  "DIAMOND",
  "BELL",
  "BAR",
  "LEMON",
  "CHERRY",
] as const;

export const DEFAULT_SLOT_STRIP = [
  "CHERRY", "LEMON", "CHERRY", "BAR", "CHERRY", "BELL", "LEMON", "CHERRY",
  "DIAMOND", "CHERRY", "LEMON", "BAR", "CHERRY", "LEMON", "CHERRY", "SEVEN",
  "CHERRY", "BAR", "LEMON", "CHERRY", "BELL", "LEMON", "CHERRY", "BAR",
  "DIAMOND", "CHERRY", "LEMON", "CHERRY", "BELL", "BAR", "LEMON", "CHERRY",
] as const;

export const ROULETTE_RED_POCKETS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export interface FrozenModelProfile {
  readonly modelId: "coinflip" | "dice" | "roulette_eu" | "slots_3x1";
  readonly category: "coinflip" | "dice" | "roulette" | "slots";
  readonly specDigest: string;
  readonly sceneProfile: "coin_toss" | "dice_d6" | "european_roulette" | "slots_3x1";
  readonly defaultRendererKind: "svg_dom" | "pixi_webgl";
  readonly defaultFallbackRenderer: "text_summary" | "svg_dom";
  readonly assetBundleId: string;
  readonly simplifiedAssetBundleId: string;
  readonly animationKey: string;
  readonly maxStakeMinor: number;
  readonly allowedModes: readonly string[];
}

export const MODEL_PROFILES: Readonly<Record<FrozenModelProfile["modelId"], FrozenModelProfile>> = {
  coinflip: {
    modelId: "coinflip",
    category: "coinflip",
    specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    sceneProfile: "coin_toss",
    defaultRendererKind: "svg_dom",
    defaultFallbackRenderer: "text_summary",
    assetBundleId: "core-zero-coin-svg-v1",
    simplifiedAssetBundleId: "core-zero-coin-svg-v1",
    animationKey: "coin_flip_spin",
    maxStakeMinor: 100_000,
    allowedModes: ["STANDARD"],
  },
  dice: {
    modelId: "dice",
    category: "dice",
    specDigest: "b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626",
    sceneProfile: "dice_d6",
    defaultRendererKind: "svg_dom",
    defaultFallbackRenderer: "text_summary",
    assetBundleId: "core-zero-dice-svg-v1",
    simplifiedAssetBundleId: "core-zero-dice-svg-v1",
    animationKey: "dice_tumble_d6",
    maxStakeMinor: 100_000,
    allowedModes: ["EXACT", "HIGH", "LOW", "OVER_4"],
  },
  roulette_eu: {
    modelId: "roulette_eu",
    category: "roulette",
    specDigest: "6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779",
    sceneProfile: "european_roulette",
    defaultRendererKind: "pixi_webgl",
    defaultFallbackRenderer: "svg_dom",
    assetBundleId: "core-zero-roulette-pixi-v1",
    simplifiedAssetBundleId: "core-zero-roulette-svg-v1",
    animationKey: "roulette_wheel_spin",
    maxStakeMinor: 100_000,
    allowedModes: ["STRAIGHT", "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"],
  },
  slots_3x1: {
    modelId: "slots_3x1",
    category: "slots",
    specDigest: "7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062",
    sceneProfile: "slots_3x1",
    defaultRendererKind: "pixi_webgl",
    defaultFallbackRenderer: "svg_dom",
    assetBundleId: "core-zero-slots3x1-pixi-v1",
    simplifiedAssetBundleId: "core-zero-slots3x1-svg-v1",
    animationKey: "slots_3x1_reel_spin",
    maxStakeMinor: 50_000,
    allowedModes: ["STANDARD"],
  },
};

export const FORBIDDEN_JSON_KEYS: ReadonlySet<string> = new Set([
  "server_seed", "revealed_server_seed", "seed_id", "params_digest",
  "reservation_id", "token_hash", "last_error", "private_key",
  "api_key", "secret", "secret_key", "password", "authorization",
  "wallet_balance", "balance", "jwt", "bearer",
  "__proto__", "constructor", "prototype",
]);

export const FORBIDDEN_SECRET_SUBSTRINGS: readonly string[] = [
  "server_seed", "revealed_server_seed", "seed_id", "params_digest",
  "reservation_id", "token_hash", "private_key", "api_key", "password", "bearer ",
];

export const FORBIDDEN_FIAT_TOKENS: ReadonlySet<string> = new Set(["BRL", "USD", "EUR", "PTS"]);
