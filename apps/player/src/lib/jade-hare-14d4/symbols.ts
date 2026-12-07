import type { SlotSymbol } from "@/lib/presentation/event-book-types";

export type HareSymbolId =
  | "wild_hare"
  | "golden_hare_ingot"
  | "jade_treasure_pouch"
  | "crimson_hare_envelopes"
  | "emerald_jade_coins"
  | "neon_festival_rockets"
  | "jade_carrot"
  | "prize_plaque";

export interface HareSymbolMeta {
  readonly id: HareSymbolId;
  readonly name: string;
  readonly tierLabel: string;
  readonly referencePoints: number;
  readonly isWild: boolean;
  readonly isPrize: boolean;
  readonly webpSrc: string;
  readonly pngSrc: string;
}

export const HARE_SYMBOLS: readonly HareSymbolMeta[] = [
  {
    id: "wild_hare",
    name: "Lebre Wild",
    tierLabel: "Substituto Universal",
    referencePoints: 200,
    isWild: true,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/wild-hare.webp",
    pngSrc: "/art/games/jade-hare/symbols/wild-hare.png",
  },
  {
    id: "golden_hare_ingot",
    name: "Lingote Lebre 24k",
    tierLabel: "Tesouro Superior",
    referencePoints: 100,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/golden-hare-ingot.webp",
    pngSrc: "/art/games/jade-hare/symbols/golden-hare-ingot.png",
  },
  {
    id: "jade_treasure_pouch",
    name: "Bolsa de Jade",
    tierLabel: "Reserva Imperial",
    referencePoints: 50,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/jade-treasure-pouch.webp",
    pngSrc: "/art/games/jade-hare/symbols/jade-treasure-pouch.png",
  },
  {
    id: "crimson_hare_envelopes",
    name: "Cartões Carmim",
    tierLabel: "Selo Urbano-Oriental",
    referencePoints: 10,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/crimson-hare-envelopes.webp",
    pngSrc: "/art/games/jade-hare/symbols/crimson-hare-envelopes.png",
  },
  {
    id: "emerald_jade_coins",
    name: "Moedas de Jade",
    tierLabel: "Emblema Duplo",
    referencePoints: 5,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/emerald-jade-coins.webp",
    pngSrc: "/art/games/jade-hare/symbols/emerald-jade-coins.png",
  },
  {
    id: "neon_festival_rockets",
    name: "Foguetes Néon",
    tierLabel: "Adorno Festivo",
    referencePoints: 3,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/neon-festival-rockets.webp",
    pngSrc: "/art/games/jade-hare/symbols/neon-festival-rockets.png",
  },
  {
    id: "jade_carrot",
    name: "Cenoura Esmeralda",
    tierLabel: "Ícone Básico",
    referencePoints: 2,
    isWild: false,
    isPrize: false,
    webpSrc: "/art/games/jade-hare/symbols/jade-carrot.webp",
    pngSrc: "/art/games/jade-hare/symbols/jade-carrot.png",
  },
  {
    id: "prize_plaque",
    name: "Placa Numérica Sintética",
    tierLabel: "Elemento Demonstrativo",
    referencePoints: 0,
    isWild: false,
    isPrize: true,
    webpSrc: "/art/games/jade-hare/symbols/prize-plaque.webp",
    pngSrc: "/art/games/jade-hare/symbols/prize-plaque.png",
  },
] as const;

export const HARE_REGULAR_SYMBOLS = HARE_SYMBOLS.filter((s) => !s.isPrize);

export const HARE_SYMBOL_BY_ID: Record<HareSymbolId, HareSymbolMeta> = Object.fromEntries(
  HARE_SYMBOLS.map((s) => [s.id, s]),
) as Record<HareSymbolId, HareSymbolMeta>;

export const HARE_SYMBOL_ORDER: readonly HareSymbolId[] = HARE_REGULAR_SYMBOLS.map((s) => s.id);

/** 10 linhas exatas documentadas na página 8 do Fortune Rabbit (geometria 3-4-3). */
export const PAYLINES_HARE_343: readonly (readonly [number, number, number])[] = [
  [1, 1, 1], // 01
  [0, 0, 0], // 02
  [2, 3, 2], // 03
  [0, 1, 0], // 04
  [2, 2, 2], // 05
  [0, 2, 0], // 06
  [2, 1, 2], // 07
  [1, 2, 1], // 08
  [1, 3, 1], // 09
  [1, 0, 1], // 10
] as const;

export const SYNTHETIC_PRIZE_LABELS = ["10", "40", "100", "200", "1.000"] as const;

export interface HareGrid343Snapshot {
  readonly columns: readonly [
    readonly [HareSymbolId, HareSymbolId, HareSymbolId],
    readonly [HareSymbolId, HareSymbolId, HareSymbolId, HareSymbolId],
    readonly [HareSymbolId, HareSymbolId, HareSymbolId],
  ];
  /** Rótulos numéricos puramente ilustrativos exibidos sobre células `prize_plaque`. */
  readonly prizeBadges: Readonly<Record<string, string>>;
  readonly winningLines: readonly number[];
  readonly highlightedKeys: ReadonlySet<string>;
}

const LEGACY_TO_HARE: Record<SlotSymbol, HareSymbolId> = {
  SEVEN: "wild_hare",
  DIAMOND: "golden_hare_ingot",
  CHERRY: "jade_treasure_pouch",
  BELL: "crimson_hare_envelopes",
  BAR: "emerald_jade_coins",
  LEMON: "jade_carrot",
};

export function hasHareLineMatch343(
  col0: readonly [HareSymbolId, HareSymbolId, HareSymbolId],
  col1: readonly [HareSymbolId, HareSymbolId, HareSymbolId, HareSymbolId],
  col2: readonly [HareSymbolId, HareSymbolId, HareSymbolId],
): number[] {
  const matched: number[] = [];
  for (let i = 0; i < PAYLINES_HARE_343.length; i++) {
    const [r0, r1, r2] = PAYLINES_HARE_343[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    if (s0 === "prize_plaque" || s1 === "prize_plaque" || s2 === "prize_plaque") continue;
    const base = [s0, s1, s2].find((s) => s !== "wild_hare") ?? "wild_hare";
    const ok = (s: HareSymbolId) => s === base || s === "wild_hare";
    if (ok(s0) && ok(s1) && ok(s2)) {
      matched.push(i + 1);
    }
  }
  return matched;
}

/**
 * Converte o EventBookV1 congelado para a grade 3-4-3 da Lebre de Jade
 * com suporte opcional ao modo alternativo de placas numéricas sintéticas.
 */
export function mapEventBookToHare343Grid(
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
  won: boolean,
  runNonce: number,
  alternativeLayout = false,
): HareGrid343Snapshot {
  if (alternativeLayout) {
    // Modo SCENE_ALTERNATIVE_LAYOUT: exibe placas numéricas sintéticas distribuídas no palco 3-4-3
    const col0: [HareSymbolId, HareSymbolId, HareSymbolId] = ["prize_plaque", "prize_plaque", "jade_carrot"];
    const col1: [HareSymbolId, HareSymbolId, HareSymbolId, HareSymbolId] = [
      "prize_plaque",
      "prize_plaque",
      "prize_plaque",
      "golden_hare_ingot",
    ];
    const col2: [HareSymbolId, HareSymbolId, HareSymbolId] = ["prize_plaque", "emerald_jade_coins", "prize_plaque"];
    const badges: Record<string, string> = {
      "0:0": "100",
      "0:1": "40",
      "1:0": "1.000",
      "1:1": "200",
      "1:2": "10",
      "2:0": "200",
      "2:2": "40",
    };
    return {
      columns: [col0, col1, col2],
      prizeBadges: badges,
      winningLines: [],
      highlightedKeys: new Set(["0:0", "0:1", "1:0", "1:1", "1:2", "2:0", "2:2"]),
    };
  }

  const mappedCenter = LEGACY_TO_HARE[symbols[0]] ?? "jade_treasure_pouch";
  const mappedAltA = LEGACY_TO_HARE[symbols[1]] ?? "jade_carrot";
  const mappedAltB = LEGACY_TO_HARE[symbols[2]] ?? "neon_festival_rockets";

  if (runNonce === 0) {
    // Repouso inicial com destaque central de placas numéricas como na página 5 do PDF
    return {
      columns: [
        ["golden_hare_ingot", "golden_hare_ingot", "wild_hare"],
        ["prize_plaque", "prize_plaque", "prize_plaque", "prize_plaque"],
        ["jade_treasure_pouch", "crimson_hare_envelopes", "neon_festival_rockets"],
      ],
      prizeBadges: { "1:0": "1.000", "1:1": "200", "1:2": "40", "1:3": "10" },
      winningLines: [],
      highlightedKeys: new Set(),
    };
  }

  if (won) {
    const pool = HARE_SYMBOL_ORDER.filter((id) => id !== mappedCenter && id !== "wild_hare");
    const fill = (idx: number) => pool[idx % pool.length]!;
    const col0: [HareSymbolId, HareSymbolId, HareSymbolId] = [fill(runNonce), mappedCenter, fill(runNonce + 1)];
    const col1: [HareSymbolId, HareSymbolId, HareSymbolId, HareSymbolId] = [
      "prize_plaque",
      runNonce % 2 === 1 ? "wild_hare" : mappedCenter,
      fill(runNonce + 2),
      fill(runNonce + 3),
    ];
    const col2: [HareSymbolId, HareSymbolId, HareSymbolId] = [fill(runNonce + 3), mappedCenter, fill(runNonce + 4)];
    const lines = hasHareLineMatch343(col0, col1, col2);
    const highlightedKeys = new Set<string>();
    for (const lineNum of lines) {
      const [r0, r1, r2] = PAYLINES_HARE_343[lineNum - 1]!;
      highlightedKeys.add(`0:${r0}`);
      highlightedKeys.add(`1:${r1}`);
      highlightedKeys.add(`2:${r2}`);
    }
    return {
      columns: [col0, col1, col2],
      prizeBadges: { "1:0": "100" },
      winningLines: lines,
      highlightedKeys,
    };
  }

  const col0: [HareSymbolId, HareSymbolId, HareSymbolId] = [
    mappedAltA,
    "crimson_hare_envelopes",
    "jade_carrot",
  ];
  const col1: [HareSymbolId, HareSymbolId, HareSymbolId, HareSymbolId] = [
    "golden_hare_ingot",
    "jade_treasure_pouch",
    "emerald_jade_coins",
    "neon_festival_rockets",
  ];
  const col2: [HareSymbolId, HareSymbolId, HareSymbolId] = [
    mappedAltB === mappedAltA ? "neon_festival_rockets" : mappedAltB,
    "golden_hare_ingot",
    "emerald_jade_coins",
  ];
  return {
    columns: [col0, col1, col2],
    prizeBadges: {},
    winningLines: [],
    highlightedKeys: new Set(),
  };
}
