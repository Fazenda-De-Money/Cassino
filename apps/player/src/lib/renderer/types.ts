export type PresentationPhase = "IDLE" | "TRANSITIONING" | "SETTLED";

export interface AuthoritativePresentationOutcome {
  modelId: "dice" | "coinflip" | "roulette_eu" | "slots_3x1" | "plinko" | "limbo";
  label: string;
  value: string;
  face?: number;
  side?: "CARA" | "COROA";
  pocket?: number;
  pocketColor?: "RED" | "BLACK" | "GREEN";
  symbols?: [string, string, string];
  bucket?: number;
  resultX100?: number;
  won: boolean;
  sourceLabel: "OBSERVED_LIVE" | "DOCUMENTED_FIXTURE";
}

export const EUROPEAN_ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29,
  7, 28, 12, 35, 3, 26,
] as const;

export const ROULETTE_RED_POCKETS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getRouletteColor(pocket: number): "RED" | "BLACK" | "GREEN" {
  if (pocket === 0) return "GREEN";
  return ROULETTE_RED_POCKETS.has(pocket) ? "RED" : "BLACK";
}

export function computeRouletteTargetAngle(pocket: number): number {
  const idx = EUROPEAN_ROULETTE_WHEEL_ORDER.indexOf(pocket as (typeof EUROPEAN_ROULETTE_WHEEL_ORDER)[number]);
  const safeIndex = idx >= 0 ? idx : 0;
  const stepAngle = 360 / EUROPEAN_ROULETTE_WHEEL_ORDER.length;
  return Number((safeIndex * stepAngle).toFixed(2));
}

export const DEMO_SCENARIOS_BY_MODEL: Record<
  AuthoritativePresentationOutcome["modelId"],
  AuthoritativePresentationOutcome[]
> = {
  dice: [
    { modelId: "dice", label: "Face 6", value: "6", face: 6, won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "dice", label: "Face 4", value: "4", face: 4, won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "dice", label: "Face 1", value: "1", face: 1, won: false, sourceLabel: "DOCUMENTED_FIXTURE" },
  ],
  coinflip: [
    { modelId: "coinflip", label: "CARA", value: "CARA", side: "CARA", won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "coinflip", label: "COROA", value: "COROA", side: "COROA", won: false, sourceLabel: "DOCUMENTED_FIXTURE" },
  ],
  roulette_eu: [
    { modelId: "roulette_eu", label: "0 GREEN", value: "0", pocket: 0, pocketColor: "GREEN", won: false, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "roulette_eu", label: "17 BLACK", value: "17", pocket: 17, pocketColor: "BLACK", won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "roulette_eu", label: "32 RED", value: "32", pocket: 32, pocketColor: "RED", won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
  ],
  slots_3x1: [
    {
      modelId: "slots_3x1",
      label: "TRIPLE_CHERRY",
      value: "CHERRY | CHERRY | CHERRY",
      symbols: ["CHERRY", "CHERRY", "CHERRY"],
      won: true,
      sourceLabel: "DOCUMENTED_FIXTURE",
    },
    {
      modelId: "slots_3x1",
      label: "NO_WIN",
      value: "CHERRY | LEMON | BAR",
      symbols: ["CHERRY", "LEMON", "BAR"],
      won: false,
      sourceLabel: "DOCUMENTED_FIXTURE",
    },
    {
      modelId: "slots_3x1",
      label: "TRIPLE_SEVEN",
      value: "SEVEN | SEVEN | SEVEN",
      symbols: ["SEVEN", "SEVEN", "SEVEN"],
      won: true,
      sourceLabel: "DOCUMENTED_FIXTURE",
    },
  ],
  plinko: [
    { modelId: "plinko", label: "MEDIUM_BUCKET_1", value: "1:LRLLLLLL", bucket: 1, won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "plinko", label: "NO_WIN", value: "4:LLRRLLRR", bucket: 4, won: false, sourceLabel: "DOCUMENTED_FIXTURE" },
  ],
  limbo: [
    { modelId: "limbo", label: "WIN_TARGET_4X", value: "2201:436", resultX100: 436, won: true, sourceLabel: "DOCUMENTED_FIXTURE" },
    { modelId: "limbo", label: "LOSS", value: "5999:160", resultX100: 160, won: false, sourceLabel: "DOCUMENTED_FIXTURE" },
  ],
};
