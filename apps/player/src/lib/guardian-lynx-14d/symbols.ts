import type { SlotSymbol } from "@/lib/presentation/event-book-types";

export type LynxSymbolId =
  | "wild_lynx"
  | "imperial_ingot"
  | "jade_scepter"
  | "emerald_pouch"
  | "crimson_scroll"
  | "temple_bells"
  | "citrus_orb";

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
    id: "wild_lynx",
    name: "Guardião Wild",
    tierLabel: "Substituto Universal",
    referencePoints: 250,
    isWild: true,
    webpSrc: "/art/guardian-lynx-14d/symbols/wild-lynx.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/wild-lynx.png",
  },
  {
    id: "imperial_ingot",
    name: "Lingote Imperial",
    tierLabel: "Tesouro Superior",
    referencePoints: 100,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/imperial-ingot.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/imperial-ingot.png",
  },
  {
    id: "jade_scepter",
    name: "Cetro de Jade",
    tierLabel: "Relíquia do Templo",
    referencePoints: 25,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/jade-scepter.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/jade-scepter.png",
  },
  {
    id: "emerald_pouch",
    name: "Bolsa Esmeralda",
    tierLabel: "Reserva Cerimonial",
    referencePoints: 10,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/emerald-pouch.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/emerald-pouch.png",
  },
  {
    id: "crimson_scroll",
    name: "Pergaminhos Carmim",
    tierLabel: "Selo Real",
    referencePoints: 8,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/crimson-scroll.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/crimson-scroll.png",
  },
  {
    id: "temple_bells",
    name: "Sinos do Templo",
    tierLabel: "Oferenda Festiva",
    referencePoints: 5,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/temple-bells.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/temple-bells.png",
  },
  {
    id: "citrus_orb",
    name: "Fruto Dourado",
    tierLabel: "Emblema Solar",
    referencePoints: 3,
    isWild: false,
    webpSrc: "/art/guardian-lynx-14d/symbols/citrus-orb.webp",
    pngSrc: "/art/guardian-lynx-14d/symbols/citrus-orb.png",
  },
] as const;

export const LYNX_SYMBOL_BY_ID: Record<LynxSymbolId, LynxSymbolMeta> = Object.fromEntries(
  LYNX_SYMBOLS.map((s) => [s.id, s]),
) as Record<LynxSymbolId, LynxSymbolMeta>;

export const LYNX_SYMBOL_ORDER: readonly LynxSymbolId[] = LYNX_SYMBOLS.map((s) => s.id);

/** 5 linhas de leitura da grade simétrica 3×3 (conforme documentação oficial). */
export const PAYLINES_3X3: readonly (readonly [number, number, number])[] = [
  [1, 1, 1], // Linha 01: Horizontal Centro
  [0, 0, 0], // Linha 02: Horizontal Topo
  [2, 2, 2], // Linha 03: Horizontal Base
  [0, 1, 2], // Linha 04: Diagonal Descendente
  [2, 1, 0], // Linha 05: Diagonal Ascendente
] as const;

export interface Grid3x3Snapshot {
  readonly columns: readonly [
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
    readonly [LynxSymbolId, LynxSymbolId, LynxSymbolId],
  ];
  readonly winningLines: readonly number[]; // índices 1-based (1..5)
  readonly highlightedKeys: ReadonlySet<string>; // `${col}:${row}`
  readonly fullGridSurge: boolean;
}

const LEGACY_TO_LYNX: Record<SlotSymbol, LynxSymbolId> = {
  SEVEN: "wild_lynx",
  DIAMOND: "imperial_ingot",
  CHERRY: "emerald_pouch",
  BELL: "jade_scepter",
  BAR: "crimson_scroll",
  LEMON: "citrus_orb",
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
    const base = [s0, s1, s2].find((s) => s !== "wild_lynx") ?? "wild_lynx";
    const ok = (s: LynxSymbolId) => s === base || s === "wild_lynx";
    if (ok(s0) && ok(s1) && ok(s2)) {
      matched.push(i + 1);
    }
  }
  return matched;
}

/**
 * Converte deterministicamente o EventBookV1 congelado (`slots_3x1`) para a grade simétrica `3×3`
 * de 5 linhas sem modificar contratos de SDK ou RNG.
 */
export function mapEventBookTo3x3Grid(
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
  won: boolean,
  runNonce: number,
): Grid3x3Snapshot {
  const mappedCenter = LEGACY_TO_LYNX[symbols[0]] ?? "imperial_ingot";
  const mappedAltA = LEGACY_TO_LYNX[symbols[1]] ?? "citrus_orb";
  const mappedAltB = LEGACY_TO_LYNX[symbols[2]] ?? "temple_bells";

  if (runNonce === 0) {
    // Repouso inicial: compõe riqueza visual com todos os símbolos sem linha vencedora ativa
    const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      "citrus_orb",
      "crimson_scroll",
      "imperial_ingot",
    ];
    const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      "jade_scepter",
      "imperial_ingot",
      "temple_bells",
    ];
    const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      "wild_lynx",
      "emerald_pouch",
      "citrus_orb",
    ];
    return {
      columns: [col0, col1, col2],
      winningLines: [],
      highlightedKeys: new Set<string>(),
      fullGridSurge: false,
    };
  }

  if (won) {
    // Em rodadas ímpares com resultado positivo, simula tela cheia / surto ×10 com o mesmo símbolo + wild
    if (runNonce % 2 === 1) {
      const surgeSym = mappedCenter === "wild_lynx" ? "emerald_pouch" : mappedCenter;
      const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, surgeSym, surgeSym];
      const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, "wild_lynx", surgeSym];
      const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [surgeSym, surgeSym, "wild_lynx"];
      const lines = hasLineMatch3x3(col0, col1, col2);
      const highlightedKeys = new Set<string>();
      for (const lineNum of lines) {
        const [r0, r1, r2] = PAYLINES_3X3[lineNum - 1]!;
        highlightedKeys.add(`0:${r0}`);
        highlightedKeys.add(`1:${r1}`);
        highlightedKeys.add(`2:${r2}`);
      }
      return {
        columns: [col0, col1, col2],
        winningLines: lines,
        highlightedKeys,
        fullGridSurge: lines.length === PAYLINES_3X3.length,
      };
    }

    // Em rodadas pares positivas: combina linha central (01) + diagonal descendente (04)
    const fillerPool = LYNX_SYMBOL_ORDER.filter((id) => id !== mappedCenter && id !== "wild_lynx");
    const fill = (idx: number) => fillerPool[idx % fillerPool.length]!;
    const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      mappedCenter,
      mappedCenter,
      fill(runNonce + 1),
    ];
    const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      fill(runNonce + 2),
      "wild_lynx",
      fill(runNonce + 3),
    ];
    const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
      fill(runNonce + 4),
      mappedCenter,
      mappedCenter,
    ];
    const lines = hasLineMatch3x3(col0, col1, col2);
    const highlightedKeys = new Set<string>();
    for (const lineNum of lines) {
      const [r0, r1, r2] = PAYLINES_3X3[lineNum - 1]!;
      highlightedKeys.add(`0:${r0}`);
      highlightedKeys.add(`1:${r1}`);
      highlightedKeys.add(`2:${r2}`);
    }
    return {
      columns: [col0, col1, col2],
      winningLines: lines,
      highlightedKeys,
      fullGridSurge: false,
    };
  }

  // Sem combinação: garante estritamente zero matches nas 5 linhas
  const col0: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
    mappedAltA === "crimson_scroll" ? "citrus_orb" : mappedAltA,
    "crimson_scroll",
    "temple_bells",
  ];
  const col1: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
    "jade_scepter",
    "emerald_pouch",
    "imperial_ingot",
  ];
  const col2: [LynxSymbolId, LynxSymbolId, LynxSymbolId] = [
    mappedAltB === "jade_scepter" || mappedAltB === "temple_bells" ? "citrus_orb" : mappedAltB,
    "temple_bells",
    "jade_scepter",
  ];
  return {
    columns: [col0, col1, col2],
    winningLines: [],
    highlightedKeys: new Set<string>(),
    fullGridSurge: false,
  };
}
