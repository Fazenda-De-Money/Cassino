export type ObsidianSymbolId =
  | "guardian_wild"
  | "emerald_crown"
  | "vault_chest"
  | "jade_chalice"
  | "bronze_seal"
  | "amber_lantern"
  | "crystal_shards";

export interface ObsidianSymbolMeta {
  readonly id: ObsidianSymbolId;
  readonly name: string;
  readonly tierLabel: string;
  readonly lineMultiplierX100: number;
  readonly weight: number;
  readonly isWild: boolean;
  readonly webpSrc: string;
}

export const OBSIDIAN_SYMBOLS: readonly ObsidianSymbolMeta[] = [
  {
    id: "guardian_wild",
    name: "Brasão do Guardião",
    tierLabel: "Coringa Wild",
    lineMultiplierX100: 1000,
    weight: 2,
    isWild: true,
    webpSrc: "/art/obsidian-bull/symbols/guardian-wild.webp",
  },
  {
    id: "emerald_crown",
    name: "Coroa Esmeralda",
    tierLabel: "Relíquia Superior",
    lineMultiplierX100: 500,
    weight: 3,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/emerald-crown.webp",
  },
  {
    id: "vault_chest",
    name: "Cofre Obsidiana",
    tierLabel: "Tesouro Forjado",
    lineMultiplierX100: 250,
    weight: 4,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/vault-chest.webp",
  },
  {
    id: "jade_chalice",
    name: "Cálice de Jade",
    tierLabel: "Artefato Cerimonial",
    lineMultiplierX100: 150,
    weight: 6,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/jade-chalice.webp",
  },
  {
    id: "bronze_seal",
    name: "Selo de Bronze",
    tierLabel: "Talismã do Templo",
    lineMultiplierX100: 100,
    weight: 8,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/bronze-seal.webp",
  },
  {
    id: "amber_lantern",
    name: "Lanterna Âmbar",
    tierLabel: "Luminária do Santuário",
    lineMultiplierX100: 50,
    weight: 11,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/amber-lantern.webp",
  },
  {
    id: "crystal_shards",
    name: "Cristais Esmeralda",
    tierLabel: "Prismas Minerais",
    lineMultiplierX100: 30,
    weight: 14,
    isWild: false,
    webpSrc: "/art/obsidian-bull/symbols/crystal-shards.webp",
  },
] as const;

export const SYMBOL_BY_ID: Record<ObsidianSymbolId, ObsidianSymbolMeta> = Object.fromEntries(
  OBSIDIAN_SYMBOLS.map((s) => [s.id, s]),
) as Record<ObsidianSymbolId, ObsidianSymbolMeta>;

export const OBSIDIAN_SYMBOL_ORDER: readonly ObsidianSymbolId[] = OBSIDIAN_SYMBOLS.map((s) => s.id);

export const WEIGHTED_REEL_STRIP: readonly ObsidianSymbolId[] = OBSIDIAN_SYMBOLS.flatMap((s) =>
  Array.from({ length: s.weight }, () => s.id),
);

/** 10 linhas de leitura da geometria assimétrica 3-4-3 (colunas com 3, 4 e 3 posições). */
export const PAYLINES_343: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], // Linha 1
  [0, 1, 0], // Linha 2
  [0, 1, 1], // Linha 3
  [1, 1, 0], // Linha 4
  [1, 1, 1], // Linha 5
  [1, 2, 1], // Linha 6
  [1, 2, 2], // Linha 7
  [2, 2, 1], // Linha 8
  [2, 2, 2], // Linha 9
  [2, 3, 2], // Linha 10
] as const;

export type ObsidianBullColumns = readonly [
  readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
  readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
  readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
];

export interface Grid343Snapshot {
  readonly columns: ObsidianBullColumns;
  readonly winningLines: readonly number[]; // índices 1-based (1..10)
  readonly highlightedKeys: ReadonlySet<string>; // `${col}:${row}`
}

export const INITIAL_IDLE_343_GRID: Grid343Snapshot = {
  columns: [
    ["emerald_crown", "vault_chest", "crystal_shards"],
    ["guardian_wild", "amber_lantern", "jade_chalice", "crystal_shards"],
    ["bronze_seal", "vault_chest", "amber_lantern"],
  ],
  winningLines: [],
  highlightedKeys: new Set<string>(),
};

export interface ObsidianGridEvaluation {
  readonly winningLines: number[];
  readonly highlightedKeys: string[];
  readonly baseMultiplierX100: number;
  readonly fullBoardBonus: boolean;
  readonly totalMultiplierX100: number;
}

export function evaluateObsidianBullGrid(columns: ObsidianBullColumns): ObsidianGridEvaluation {
  const [col0, col1, col2] = columns;
  const winningLines: number[] = [];
  const highlightedSet = new Set<string>();
  let baseMultiplierX100 = 0;

  for (let i = 0; i < PAYLINES_343.length; i += 1) {
    const [r0, r1, r2] = PAYLINES_343[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    const base = [s0, s1, s2].find((s) => s !== "guardian_wild") ?? "guardian_wild";
    const ok = (s: ObsidianSymbolId) => s === base || s === "guardian_wild";
    if (ok(s0) && ok(s1) && ok(s2)) {
      winningLines.push(i + 1);
      highlightedSet.add(`0:${r0}`);
      highlightedSet.add(`1:${r1}`);
      highlightedSet.add(`2:${r2}`);
      baseMultiplierX100 += SYMBOL_BY_ID[base].lineMultiplierX100;
    }
  }

  // Bônus de Tabuleiro Cheio (×2) quando todas as 10 células formam o mesmo símbolo (+ wilds)
  const allCells: ObsidianSymbolId[] = [...col0, ...col1, ...col2];
  const boardTarget = allCells.find((s) => s !== "guardian_wild") ?? "guardian_wild";
  const fullBoardBonus = winningLines.length === 10 && allCells.every((s) => s === boardTarget || s === "guardian_wild");
  const totalMultiplierX100 = fullBoardBonus ? baseMultiplierX100 * 2 : baseMultiplierX100;

  return {
    winningLines,
    highlightedKeys: [...highlightedSet],
    baseMultiplierX100,
    fullBoardBonus,
    totalMultiplierX100,
  };
}

export const HIGH_PRIZE_MULTIPLIER_X100 = 200;

export function isHighPrizeGoldOutcome(
  won: boolean,
  multiplierX100: number,
  goldenForgeTriggered: boolean,
): boolean {
  return goldenForgeTriggered || (won && multiplierX100 >= HIGH_PRIZE_MULTIPLIER_X100);
}

export function resolveObsidianSpinDurationMs(highPrizeGold: boolean, quickSpin: boolean): number {
  if (highPrizeGold) return quickSpin ? 1850 : 3200;
  return quickSpin ? 780 : 1380;
}

export function computeSpinGoldTransformProgress(progress: number): number {
  return Math.max(0, Math.min(1, (progress - 0.12) / 0.56));
}

/**
 * Posição contínua do topo do rolo em unidades de célula (`totalSteps` -> `0`).
 * Desaceleração monotônica com micro-assentamento mecânico fixo de atrito (0,16 célula),
 * sem reverter múltiplas linhas antes da parada.
 */
export function computeReelScrollTop(localU: number, totalSteps: number): number {
  const u = Math.max(0, Math.min(1, localU));
  if (u >= 1) return 0;
  const basePos = Math.pow(1 - u, 3.2) * totalSteps;
  const bounce = u > 0.86 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) * 0.16 : 0;
  return basePos - bounce;
}

/**
 * Resolve qual símbolo ocupa o índice `stripIdx` na fita física do rolo:
 * os símbolos finais da rodada (`0 .. rows-1`) já entram visíveis pelo topo
 * durante a desaceleração e assentam no lugar exato sem troca de textura na parada.
 */
export function resolveReelStripSymbol(
  stripIdx: number,
  targetCol: readonly string[],
  startCol: readonly string[],
  totalSteps: number,
  symbolOrder: readonly string[],
  colIndex: number,
): string {
  if (stripIdx >= 0 && stripIdx < targetCol.length) {
    return targetCol[stripIdx]!;
  }
  if (stripIdx >= totalSteps && stripIdx < totalSteps + startCol.length) {
    return startCol[stripIdx - totalSteps]!;
  }
  const ringLen = Math.max(1, symbolOrder.length);
  const ringIdx = (((stripIdx + colIndex * 3) % ringLen) + ringLen) % ringLen;
  return symbolOrder[ringIdx] ?? targetCol[0]!;
}
