import type { SlotSymbol } from "@/lib/presentation/event-book-types";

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
  readonly referencePoints: number;
  readonly isWild: boolean;
  readonly webpSrc: string;
  readonly pngSrc: string;
}

export const OBSIDIAN_SYMBOLS: readonly ObsidianSymbolMeta[] = [
  {
    id: "guardian_wild",
    name: "Brasão do Guardião",
    tierLabel: "Substituto Universal",
    referencePoints: 200,
    isWild: true,
    webpSrc: "/art/obsidian-bull-13d3/symbols/guardian-wild.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/guardian-wild.png",
  },
  {
    id: "emerald_crown",
    name: "Coroa Esmeralda",
    tierLabel: "Relíquia Superior",
    referencePoints: 100,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/emerald-crown.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/emerald-crown.png",
  },
  {
    id: "vault_chest",
    name: "Cofre Obsidiana",
    tierLabel: "Tesouro Forjado",
    referencePoints: 50,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/vault-chest.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/vault-chest.png",
  },
  {
    id: "jade_chalice",
    name: "Cálice de Jade",
    tierLabel: "Artefato Cerimonial",
    referencePoints: 20,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/jade-chalice.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/jade-chalice.png",
  },
  {
    id: "bronze_seal",
    name: "Selo de Bronze",
    tierLabel: "Talismã do Templo",
    referencePoints: 10,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/bronze-seal.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/bronze-seal.png",
  },
  {
    id: "amber_lantern",
    name: "Lanterna Âmbar",
    tierLabel: "Luminária do Santuário",
    referencePoints: 5,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/amber-lantern.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/amber-lantern.png",
  },
  {
    id: "crystal_shards",
    name: "Cristais Esmeralda",
    tierLabel: "Prismas Minerais",
    referencePoints: 3,
    isWild: false,
    webpSrc: "/art/obsidian-bull-13d3/symbols/crystal-shards.webp",
    pngSrc: "/art/obsidian-bull-13d3/symbols/crystal-shards.png",
  },
] as const;

export const SYMBOL_BY_ID: Record<ObsidianSymbolId, ObsidianSymbolMeta> = Object.fromEntries(
  OBSIDIAN_SYMBOLS.map((s) => [s.id, s]),
) as Record<ObsidianSymbolId, ObsidianSymbolMeta>;

export const OBSIDIAN_SYMBOL_ORDER: readonly ObsidianSymbolId[] = OBSIDIAN_SYMBOLS.map((s) => s.id);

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

export interface Grid343Snapshot {
  readonly columns: readonly [
    readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
    readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
    readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
  ];
  readonly winningLines: readonly number[]; // índices 1-based (1..10)
  readonly highlightedKeys: ReadonlySet<string>; // `${col}:${row}`
}

const LEGACY_TO_OBSIDIAN: Record<SlotSymbol, ObsidianSymbolId> = {
  SEVEN: "guardian_wild",
  DIAMOND: "emerald_crown",
  CHERRY: "vault_chest",
  BELL: "jade_chalice",
  BAR: "bronze_seal",
  LEMON: "amber_lantern",
};

function hasLineMatch(
  col0: readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
  col1: readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
  col2: readonly [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId],
): number[] {
  const matched: number[] = [];
  for (let i = 0; i < PAYLINES_343.length; i++) {
    const [r0, r1, r2] = PAYLINES_343[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    const base = [s0, s1, s2].find((s) => s !== "guardian_wild") ?? "guardian_wild";
    const ok = (s: ObsidianSymbolId) => s === base || s === "guardian_wild";
    if (ok(s0) && ok(s1) && ok(s2)) {
      matched.push(i + 1);
    }
  }
  return matched;
}

/**
 * Converte deterministicamente o EventBookV1 congelado (`slots_3x1`) para a grade visual `3-4-3`
 * sem alterar contratos do SDK ou RNG.
 */
export function mapEventBookTo343Grid(
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
  won: boolean,
  runNonce: number,
): Grid343Snapshot {
  const mappedCenter = LEGACY_TO_OBSIDIAN[symbols[0]] ?? "vault_chest";
  const mappedAltA = LEGACY_TO_OBSIDIAN[symbols[1]] ?? "amber_lantern";
  const mappedAltB = LEGACY_TO_OBSIDIAN[symbols[2]] ?? "crystal_shards";

  if (runNonce === 0) {
    // Tela inicial rica exibindo os 7 símbolos autorais sem combinação ativa
    const col0: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      "emerald_crown",
      "vault_chest",
      "crystal_shards",
    ];
    const col1: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      "guardian_wild",
      "amber_lantern",
      "jade_chalice",
      "crystal_shards",
    ];
    const col2: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      "bronze_seal",
      "vault_chest",
      "amber_lantern",
    ];
    return {
      columns: [col0, col1, col2],
      winningLines: [],
      highlightedKeys: new Set<string>(),
    };
  }

  if (won) {
    // Linha central 5 ([1,1,1]) e wild estratégico no centro ou ponta para clareza visual
    const nonMatchingPool = OBSIDIAN_SYMBOL_ORDER.filter(
      (id) => id !== mappedCenter && id !== "guardian_wild",
    );
    const fill = (idx: number) => nonMatchingPool[idx % nonMatchingPool.length]!;
    const winSymCol1 = runNonce % 2 === 1 ? "guardian_wild" : mappedCenter;
    const col0: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      fill(runNonce + 0),
      mappedCenter,
      fill(runNonce + 1),
    ];
    const col1: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      fill(runNonce + 2),
      winSymCol1,
      fill(runNonce + 3),
      fill(runNonce + 4),
    ];
    const col2: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
      fill(runNonce + 3),
      mappedCenter,
      fill(runNonce + 1),
    ];
    const lines = hasLineMatch(col0, col1, col2);
    const highlightedKeys = new Set<string>();
    for (const lineNum of lines) {
      const [r0, r1, r2] = PAYLINES_343[lineNum - 1]!;
      highlightedKeys.add(`0:${r0}`);
      highlightedKeys.add(`1:${r1}`);
      highlightedKeys.add(`2:${r2}`);
    }
    return { columns: [col0, col1, col2], winningLines: lines, highlightedKeys };
  }

  // Sem combinação: garante zero matches nas 10 linhas mantendo variedade visual dos 7 símbolos
  const col0: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
    mappedAltA,
    "bronze_seal",
    "crystal_shards",
  ];
  const col1: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
    "emerald_crown",
    "jade_chalice",
    "vault_chest",
    mappedAltA === "amber_lantern" ? "vault_chest" : "amber_lantern",
  ];
  const col2: [ObsidianSymbolId, ObsidianSymbolId, ObsidianSymbolId] = [
    mappedAltB === mappedAltA ? "amber_lantern" : mappedAltB,
    "emerald_crown",
    "jade_chalice",
  ];
  return {
    columns: [col0, col1, col2],
    winningLines: [],
    highlightedKeys: new Set<string>(),
  };
}
