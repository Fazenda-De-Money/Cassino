/**
 * Cenários sintéticos determinísticos para as 4 demonstrações visuais isoladas (10D.1).
 * Zero RNG em tempo real, zero ledger, zero fluxo monetário.
 */

export interface MinesScenario {
  readonly id: string;
  readonly label: string;
  readonly mineCount: number;
  readonly mineIndices: readonly number[];
  readonly demoRevealOrder: readonly number[];
}

export const MINES_SCENARIOS: readonly MinesScenario[] = [
  {
    id: "mines-cenario-3",
    label: "3 Minas · Trilha Esmeralda",
    mineCount: 3,
    mineIndices: [3, 12, 19],
    demoRevealOrder: [0, 6, 7, 13, 18, 24],
  },
  {
    id: "mines-cenario-5",
    label: "5 Minas · Campo Denso",
    mineCount: 5,
    mineIndices: [1, 8, 11, 16, 22],
    demoRevealOrder: [0, 5, 6, 12, 17, 23],
  },
];

export interface WheelSegment {
  readonly index: number;
  readonly label: string;
  readonly tier: "emerald" | "gold" | "obsidian";
}

export const WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { index: 0, label: "1×", tier: "obsidian" },
  { index: 1, label: "2×", tier: "emerald" },
  { index: 2, label: "1×", tier: "obsidian" },
  { index: 3, label: "4×", tier: "gold" },
  { index: 4, label: "1×", tier: "obsidian" },
  { index: 5, label: "2×", tier: "emerald" },
  { index: 6, label: "1×", tier: "obsidian" },
  { index: 7, label: "3×", tier: "emerald" },
  { index: 8, label: "1×", tier: "obsidian" },
  { index: 9, label: "8×", tier: "gold" },
  { index: 10, label: "2×", tier: "emerald" },
  { index: 11, label: "5×", tier: "gold" },
];

export interface WheelScenario {
  readonly id: string;
  readonly label: string;
  readonly targetIndex: number;
  readonly description: string;
}

export const WHEEL_SCENARIOS: readonly WheelScenario[] = [
  {
    id: "wheel-emerald-4x",
    label: "Cenário A · 4× Ouro",
    targetIndex: 3,
    description: "Ponteiro parou no setor 4× (Ouro Escovado)",
  },
  {
    id: "wheel-crown-8x",
    label: "Cenário B · 8× Coroa",
    targetIndex: 9,
    description: "Ponteiro parou no setor 8× (Coroa Esmeralda)",
  },
  {
    id: "wheel-jade-2x",
    label: "Cenário C · 2× Esmeralda",
    targetIndex: 5,
    description: "Ponteiro parou no setor 2× (Esmeralda)",
  },
];

export interface CrashScenario {
  readonly id: string;
  readonly label: string;
  readonly stopFactor: number;
  readonly durationMs: number;
}

export const CRASH_SCENARIOS: readonly CrashScenario[] = [
  { id: "crash-240", label: "Parada 2.40×", stopFactor: 2.4, durationMs: 2200 },
  { id: "crash-165", label: "Parada 1.65×", stopFactor: 1.65, durationMs: 1700 },
  { id: "crash-410", label: "Parada 4.10×", stopFactor: 4.1, durationMs: 2600 },
];

export interface JackpotGroup {
  readonly id: string;
  readonly label: string;
  readonly sharePct: number;
  readonly color: string;
}

export const JACKPOT_GROUPS: readonly JackpotGroup[] = [
  { id: "esmeralda", label: "Grupo Esmeralda", sharePct: 30, color: "#16b364" },
  { id: "ouro", label: "Grupo Ouro", sharePct: 25, color: "#e5b54d" },
  { id: "jade", label: "Grupo Jade", sharePct: 20, color: "#2dd4bf" },
  { id: "ambar", label: "Grupo Âmbar", sharePct: 15, color: "#d97706" },
  { id: "onix", label: "Grupo Ônix", sharePct: 10, color: "#475569" },
];

export interface JackpotScenario {
  readonly id: string;
  readonly label: string;
  readonly targetGroupId: string;
}

export const JACKPOT_SCENARIOS: readonly JackpotScenario[] = [
  { id: "jackpot-esmeralda", label: "Seleção A · Esmeralda", targetGroupId: "esmeralda" },
  { id: "jackpot-ouro", label: "Seleção B · Ouro", targetGroupId: "ouro" },
  { id: "jackpot-jade", label: "Seleção C · Jade", targetGroupId: "jade" },
];
