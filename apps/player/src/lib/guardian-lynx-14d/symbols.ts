import type { SlotSymbol } from "@/lib/presentation/event-book-types";

export type LynxSymbolId =
  | "jade_gem"
  | "paw_medallion"
  | "guardian_shield"
  | "amber_lantern"
  | "emerald_scroll"
  | "jade_flower"
  | "jade_leaf";

export interface LynxSymbolMeta {
  readonly id: LynxSymbolId;
  readonly name: string;
  readonly tierLabel: string;
  readonly referencePoints: number;
  readonly isWild: boolean;
  readonly webpSrc: string;
  readonly pngSrc: string;
}

export const LYNX_SYMBOLS: readonly LynxSymbolMeta[] = [
  {
    id: "jade_gem",
    name: "Gema Facetada",
    tierLabel: "Wild Esmeralda",
    referencePoints: 250,
    isWild: true,
    webpSrc: "/art/games/guardian-lynx/symbols/jade-gem.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/jade-gem.png",
  },
  {
    id: "paw_medallion",
    name: "Medalhão de Pata",
    tierLabel: "Relíquia Dourada",
    referencePoints: 100,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/paw-medallion.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/paw-medallion.png",
  },
  {
    id: "guardian_shield",
    name: "Escudo Esmeralda",
    tierLabel: "Guarda do Templo",
    referencePoints: 25,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/guardian-shield.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/guardian-shield.png",
  },
  {
    id: "amber_lantern",
    name: "Lanterna Âmbar",
    tierLabel: "Fogo Sagrado",
    referencePoints: 10,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/amber-lantern.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/amber-lantern.png",
  },
  {
    id: "emerald_scroll",
    name: "Pergaminho Real",
    tierLabel: "Selo do Santuário",
    referencePoints: 8,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/emerald-scroll.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/emerald-scroll.png",
  },
  {
    id: "jade_flower",
    name: "Flor de Jade",
    tierLabel: "Lótus Esculpida",
    referencePoints: 5,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/jade-flower.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/jade-flower.png",
  },
  {
    id: "jade_leaf",
    name: "Folha de Jade",
    tierLabel: "Talismã Dourado",
    referencePoints: 3,
    isWild: false,
    webpSrc: "/art/games/guardian-lynx/symbols/jade-leaf.webp",
    pngSrc: "/art/games/guardian-lynx/symbols/jade-leaf.png",
  },
] as const;

export const LYNX_SYMBOL_BY_ID: Record<LynxSymbolId, LynxSymbolMeta> = Object.fromEntries(
  LYNX_SYMBOLS.map((s) => [s.id, s]),
) as Record<LynxSymbolId, LynxSymbolMeta>;

export const LYNX_SYMBOL_ORDER: readonly LynxSymbolId[] = LYNX_SYMBOLS.map((s) => s.id);

/** 5 linhas de leitura da grade simétrica 3×3 (sem alterar contratos de RNG/EventBook). */
export const PAYLINES_3X3: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [0, 0, 0],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
] as const;

export interface Grid3x3Snapshot {
  readonly columns: readonly [
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
  ];
  readonly winningLines: readonly number[];
  readonly highlightedKeys: ReadonlySet<string>;
  readonly fullGridSurge: boolean;
}

const LEGACY_TO_LYNX: Record<SlotSymbol, LynxSymbolId> = {
  SEVEN: "jade_gem",
  DIAMOND: "paw_medallion",
  CHERRY: "amber_lantern",
  BELL: "guardian_shield",
  BAR: "emerald_scroll",
  LEMON: "jade_leaf",
};

export function hasLineMatch3x3(
  col0: readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
  col1: readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
  col2: readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
): number[] {
  const matched: number[] = [];
  for (let i = 0; i < PAYLINES_3X3.length; i++) {
    const [r0, r1, r2] = PAYLINES_3X3[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    const base = [s0, s1, s2].find((s) => s !== "jade_gem") ?? "jade_gem";
    const ok = (s: LynxSymbolId) => s === base || s === "jade_gem";
    if (ok(s0) && ok(s1) && ok(s2)) {
      matched.push(i + 1);
    }
  }
  return matched;
}

/** Constrói tira determinística de uma coluna cujo final [0..2] é exatamente o resultado alvo (zero teleporte). */
export function buildDeterministicReelStrip(
  targetColumn: readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
  cycles: number,
  colIndex: number,
): readonly LynxSymbolId[] {
  const totalSpinSteps = Math.max(3, cycles * 3);
  const tailBuffer = 2; // padding extra para overshoot positivo/negativo de easeOutBack
  const len = totalSpinSteps + 3 + tailBuffer * 2;
  const strip: LynxSymbolId[] = new Array(len);
  const nOrder = LYNX_SYMBOL_ORDER.length;

  for (let i = 0; i < len; i++) {
    const logical = i - tailBuffer;
    if (logical >= 0 && logical < 3) {
      strip[i] = targetColumn[logical]!;
    } else {
      const idx = Math.abs(logical * 3 + colIndex * 2 + 1) % nOrder;
      strip[i] = LYNX_SYMBOL_ORDER[idx]!;
    }
  }
  return strip;
}

function buildHighlightedKeys(lines: readonly number[]): Set<string> {
  const keys = new Set<string>();
  for (const lineNum of lines) {
    const [r0, r1, r2] = PAYLINES_3X3[lineNum - 1]!;
    keys.add(`0:${r0}`);
    keys.add(`1:${r1}`);
    keys.add(`2:${r2}`);
  }
  return keys;
}

export function mapEventBookTo3x3Grid(
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
  won: boolean,
  runNonce: number,
): Grid3x3Snapshot {
  const mappedCenter = LEGACY_TO_LYNX[symbols[0]] ?? "paw_medallion";
  const mappedAltA = LEGACY_TO_LYNX[symbols[1]] ?? "jade_leaf";
  const mappedAltB = LEGACY_TO_LYNX[symbols[2]] ?? "jade_flower";

  if (runNonce === 0) {
    return {
      columns: [
        ["jade_leaf", "emerald_scroll", "paw_medallion"],
        ["guardian_shield", "paw_medallion", "jade_flower"],
        ["jade_gem", "amber_lantern", "jade_leaf"],
      ],
      winningLines: [],
      highlightedKeys: new Set<string>(),
      fullGridSurge: false,
    };
  }

  if (won) {
    if (runNonce % 2 === 1) {
      const surgeSym = mappedCenter === "jade_gem" ? "amber_lantern" : mappedCenter;
      const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, surgeSym, surgeSym];
      const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, "jade_gem", surgeSym];
      const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, surgeSym, "jade_gem"];
      const lines = hasLineMatch3x3(col0, col1, col2);
      return {
        columns: [col0, col1, col2],
        winningLines: lines,
        highlightedKeys: buildHighlightedKeys(lines),
        fullGridSurge: lines.length === PAYLINES_3X3.length,
      };
    }

    const pool = LYNX_SYMBOL_ORDER.filter((id) => id !== mappedCenter && id !== "jade_gem");
    const pick = (offset: number) => pool[offset % pool.length]!;
    const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [mappedCenter, mappedCenter, pick(runNonce + 1)];
    const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [pick(runNonce + 2), "jade_gem", pick(runNonce + 3)];
    const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [pick(runNonce + 4), mappedCenter, mappedCenter];
    const lines = hasLineMatch3x3(col0, col1, col2);
    return {
      columns: [col0, col1, col2],
      winningLines: lines,
      highlightedKeys: buildHighlightedKeys(lines),
      fullGridSurge: false,
    };
  }

  return {
    columns: [
      [mappedAltA === "emerald_scroll" ? "jade_leaf" : mappedAltA, "emerald_scroll", "jade_flower"],
      ["guardian_shield", "amber_lantern", "paw_medallion"],
      [
        mappedAltB === "guardian_shield" || mappedAltB === "jade_flower" ? "jade_leaf" : mappedAltB,
        "jade_flower",
        "guardian_shield",
      ],
    ],
    winningLines: [],
    highlightedKeys: new Set<string>(),
    fullGridSurge: false,
  };
}
