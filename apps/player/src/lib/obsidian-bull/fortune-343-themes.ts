import {
  OBSIDIAN_SYMBOLS,
  PAYLINES_343,
  INITIAL_IDLE_343_GRID,
} from "./symbols";

export type Fortune343ThemeId = "obsidian-bull" | "lunar-rabbit";
export type FestivalAudioTheme = "obsidian_festival" | "lunar_rabbit_festival";
export type Fortune343CrownStyle = "bull-horns" | "rabbit-ears";

export interface Fortune343SymbolMeta {
  readonly id: string;
  readonly name: string;
  readonly tierLabel: string;
  readonly lineMultiplierX100: number;
  readonly weight: number;
  readonly isWild: boolean;
  readonly webpSrc: string;
}

export type Fortune343Columns = readonly [
  readonly [string, string, string],
  readonly [string, string, string, string],
  readonly [string, string, string],
];

export interface Fortune343GridSnapshot {
  readonly columns: Fortune343Columns;
  readonly winningLines: readonly number[];
  readonly highlightedKeys: ReadonlySet<string>;
}

export interface Fortune343Evaluation {
  readonly winningLines: number[];
  readonly highlightedKeys: string[];
  readonly baseMultiplierX100: number;
  readonly fullBoardBonus: boolean;
  readonly totalMultiplierX100: number;
}

export const LUNAR_RABBIT_SYMBOLS: readonly Fortune343SymbolMeta[] = [
  {
    id: "rabbit_wild",
    name: "Medalhão Coelho Lunar",
    tierLabel: "Coringa Wild",
    lineMultiplierX100: 1000,
    weight: 2,
    isWild: true,
    webpSrc: "/art/lunar-rabbit/symbols/rabbit-wild.webp",
  },
  {
    id: "gold_ingot",
    name: "Lingote Coelho 24K",
    tierLabel: "Relíquia Superior",
    lineMultiplierX100: 500,
    weight: 3,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/gold-ingot.webp",
  },
  {
    id: "jade_pouch",
    name: "Bolsa da Fortuna",
    tierLabel: "Tesouro Lunar",
    lineMultiplierX100: 250,
    weight: 4,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/jade-pouch.webp",
  },
  {
    id: "red_envelope",
    name: "Envelopes Lunares",
    tierLabel: "Presente Cerimonial",
    lineMultiplierX100: 150,
    weight: 6,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/red-envelope.webp",
  },
  {
    id: "jade_coins",
    name: "Moedas de Jade",
    tierLabel: "Talismã do Templo",
    lineMultiplierX100: 100,
    weight: 8,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/jade-coins.webp",
  },
  {
    id: "lunar_rockets",
    name: "Fogos Lunares",
    tierLabel: "Espetáculo Festivo",
    lineMultiplierX100: 50,
    weight: 11,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/lunar-rockets.webp",
  },
  {
    id: "golden_carrot",
    name: "Cenoura Dourada",
    tierLabel: "Gema da Colheita",
    lineMultiplierX100: 30,
    weight: 14,
    isWild: false,
    webpSrc: "/art/lunar-rabbit/symbols/golden-carrot.webp",
  },
] as const;

export const LUNAR_RABBIT_SYMBOL_BY_ID: Record<string, Fortune343SymbolMeta> = Object.fromEntries(
  LUNAR_RABBIT_SYMBOLS.map((s) => [s.id, s]),
);

export const LUNAR_RABBIT_SYMBOL_ORDER: readonly string[] = LUNAR_RABBIT_SYMBOLS.map((s) => s.id);

export const LUNAR_RABBIT_WEIGHTED_REEL_STRIP: readonly string[] = LUNAR_RABBIT_SYMBOLS.flatMap((s) =>
  Array.from({ length: s.weight }, () => s.id),
);

export const INITIAL_LUNAR_RABBIT_GRID: Fortune343GridSnapshot = {
  columns: [
    ["gold_ingot", "jade_pouch", "golden_carrot"],
    ["rabbit_wild", "lunar_rockets", "red_envelope", "golden_carrot"],
    ["jade_coins", "jade_pouch", "lunar_rockets"],
  ],
  winningLines: [],
  highlightedKeys: new Set<string>(),
};

/** Avaliador compartilhado 3-4-3 (10 linhas + Bônus de Tabuleiro Cheio ×2). */
export function evaluate343Grid(
  columns: Fortune343Columns,
  symbolById: Record<string, Fortune343SymbolMeta>,
  wildId: string,
): Fortune343Evaluation {
  const [col0, col1, col2] = columns;
  const winningLines: number[] = [];
  const highlightedSet = new Set<string>();
  let baseMultiplierX100 = 0;

  for (let i = 0; i < PAYLINES_343.length; i += 1) {
    const [r0, r1, r2] = PAYLINES_343[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    const base = [s0, s1, s2].find((s) => s !== wildId) ?? wildId;
    const ok = (s: string) => s === base || s === wildId;
    if (ok(s0) && ok(s1) && ok(s2)) {
      winningLines.push(i + 1);
      highlightedSet.add(`0:${r0}`);
      highlightedSet.add(`1:${r1}`);
      highlightedSet.add(`2:${r2}`);
      baseMultiplierX100 += symbolById[base]?.lineMultiplierX100 ?? 0;
    }
  }

  const allCells: string[] = [...col0, ...col1, ...col2];
  const boardTarget = allCells.find((s) => s !== wildId) ?? wildId;
  const fullBoardBonus = winningLines.length === 10 && allCells.every((s) => s === boardTarget || s === wildId);
  const totalMultiplierX100 = fullBoardBonus ? baseMultiplierX100 * 2 : baseMultiplierX100;

  return {
    winningLines,
    highlightedKeys: [...highlightedSet],
    baseMultiplierX100,
    fullBoardBonus,
    totalMultiplierX100,
  };
}

export interface Fortune343FramePalette {
  readonly outerBg: number;
  readonly outerBorder: number;
  readonly centerBorder: number;
  readonly innerTrim: number;
  readonly crownFill: number;
  readonly crownStroke: number;
  readonly reelBg: number;
  readonly gemFill: number;
  readonly plaqueBg: number;
  readonly auraPrimary: number;
  readonly auraSecondary: number;
  readonly winAccentHex: string;
}

export interface Fortune343ThemeConfig {
  readonly id: Fortune343ThemeId;
  readonly title: string;
  readonly apiAction: "obsidian_bull_spin" | "lunar_rabbit_spin";
  readonly bgmTheme: FestivalAudioTheme;
  readonly crownStyle: Fortune343CrownStyle;
  readonly wildId: string;
  readonly symbols: readonly Fortune343SymbolMeta[];
  readonly symbolById: Record<string, Fortune343SymbolMeta>;
  readonly symbolOrder: readonly string[];
  readonly initialGrid: Fortune343GridSnapshot;
  readonly assets: {
    readonly backdrop: string;
    readonly backdropGold: string;
    readonly mascotIdle: string;
    readonly mascotGesture: string;
    readonly mascotGold: string;
  };
  readonly mascotLayout: {
    readonly heightPx: number;
    readonly anchorY: number;
    readonly auraY: number;
    readonly auraGlowY: number;
  };
  readonly palette: Fortune343FramePalette;
  readonly copy: {
    readonly marqueeIdle: string;
    readonly marqueeNormalSpin: string;
    readonly marqueeHighSpin: string;
    readonly highBadgeLabel: string;
    readonly readyAriaText: string;
    readonly pixiAriaPrefix: string;
    readonly svgAriaPrefix: string;
    readonly rulesIntro: string;
    readonly highEventDesc: string;
    readonly spinErrorText: string;
    readonly historyHighTag: string;
  };
}

const OBSIDIAN_SYMBOL_BY_STR_ID: Record<string, Fortune343SymbolMeta> = Object.fromEntries(
  OBSIDIAN_SYMBOLS.map((s) => [s.id, s]),
);

export const FORTUNE_343_THEMES: Record<Fortune343ThemeId, Fortune343ThemeConfig> = {
  "obsidian-bull": {
    id: "obsidian-bull",
    title: "Touro Obsidiana 3-4-3",
    apiAction: "obsidian_bull_spin",
    bgmTheme: "obsidian_festival",
    crownStyle: "bull-horns",
    wildId: "guardian_wild",
    symbols: OBSIDIAN_SYMBOLS,
    symbolById: OBSIDIAN_SYMBOL_BY_STR_ID,
    symbolOrder: OBSIDIAN_SYMBOLS.map((s) => s.id),
    initialGrid: INITIAL_IDLE_343_GRID as Fortune343GridSnapshot,
    assets: {
      backdrop: "/art/obsidian-bull/sanctuary-backdrop.webp",
      backdropGold: "/art/obsidian-bull/sanctuary-gold-backdrop.webp",
      mascotIdle: "/art/obsidian-bull/guardian-bull-idle.webp",
      mascotGesture: "/art/obsidian-bull/bull-gesture.webp",
      mascotGold: "/art/obsidian-bull/bull-golden-transform.webp",
    },
    mascotLayout: {
      heightPx: 256,
      anchorY: 832,
      auraY: 686,
      auraGlowY: 696,
    },
    palette: {
      outerBg: 0x17130f,
      outerBorder: 0xd4a448,
      centerBorder: 0xe3b85d,
      innerTrim: 0x6f5120,
      crownFill: 0xc4933b,
      crownStroke: 0xf7d889,
      reelBg: 0xf3e6c8,
      gemFill: 0x24d184,
      plaqueBg: 0x111716,
      auraPrimary: 0xf2c04c,
      auraSecondary: 0x25d383,
      winAccentHex: "#22c55e",
    },
    copy: {
      marqueeIdle: "TOURO OBSIDIANA · 10 LINHAS",
      marqueeNormalSpin: "ROLOS 3-4-3 EM MOVIMENTO",
      marqueeHighSpin: "FORJA DOURADA · TRANSFORMANDO...",
      highBadgeLabel: "FORJA DOURADA",
      readyAriaText: "Touro Obsidiana pronto para girar",
      pixiAriaPrefix: "Touro Obsidiana 3-4-3 WebGL",
      svgAriaPrefix: "Touro Obsidiana 3-4-3 acessível",
      rulesIntro:
        "Grade assimétrica 3-4-3 com 10 linhas de pagamento da esquerda para a direita. O Brasão do Guardião (Wild) substitui todos os símbolos. Tabuleiro cheio de um mesmo símbolo dobra o prêmio total (×2).",
      highEventDesc: "Ao surgir a Forja Dourada, os rolos prolongam o giro enquanto o Touro vira Ouro 100%.",
      spinErrorText: "Não foi possível girar o Touro Obsidiana.",
      historyHighTag: "Forja Dourada",
    },
  },
  "lunar-rabbit": {
    id: "lunar-rabbit",
    title: "Coelho Lunar 3-4-3",
    apiAction: "lunar_rabbit_spin",
    bgmTheme: "lunar_rabbit_festival",
    crownStyle: "rabbit-ears",
    wildId: "rabbit_wild",
    symbols: LUNAR_RABBIT_SYMBOLS,
    symbolById: LUNAR_RABBIT_SYMBOL_BY_ID,
    symbolOrder: LUNAR_RABBIT_SYMBOL_ORDER,
    initialGrid: INITIAL_LUNAR_RABBIT_GRID,
    assets: {
      backdrop: "/art/lunar-rabbit/backdrop.webp",
      backdropGold: "/art/lunar-rabbit/backdrop-gold.webp",
      mascotIdle: "/art/lunar-rabbit/idle.webp",
      mascotGesture: "/art/lunar-rabbit/gesture.webp",
      mascotGold: "/art/lunar-rabbit/golden.webp",
    },
    mascotLayout: {
      heightPx: 262,
      anchorY: 836,
      auraY: 690,
      auraGlowY: 700,
    },
    palette: {
      outerBg: 0x10182b,
      outerBorder: 0xe6bd64,
      centerBorder: 0xf4cf76,
      innerTrim: 0x265963,
      crownFill: 0xd4a448,
      crownStroke: 0xfef08a,
      reelBg: 0xf5ecd6,
      gemFill: 0x2dd4bf,
      plaqueBg: 0x0c1724,
      auraPrimary: 0xf2c04c,
      auraSecondary: 0x2dd4bf,
      winAccentHex: "#2dd4bf",
    },
    copy: {
      marqueeIdle: "COELHO LUNAR · 10 LINHAS",
      marqueeNormalSpin: "ROLOS 3-4-3 EM MOVIMENTO",
      marqueeHighSpin: "LUA DOURADA · TRANSFORMANDO...",
      highBadgeLabel: "LUA DOURADA",
      readyAriaText: "Coelho Lunar pronto para girar",
      pixiAriaPrefix: "Coelho Lunar 3-4-3 WebGL",
      svgAriaPrefix: "Coelho Lunar 3-4-3 acessível",
      rulesIntro:
        "Grade assimétrica 3-4-3 com 10 linhas de pagamento da esquerda para a direita. O Medalhão Coelho Lunar (Wild) substitui todos os símbolos. Tabuleiro cheio de um mesmo símbolo dobra o prêmio total (×2).",
      highEventDesc: "Ao surgir a Lua Dourada, os rolos prolongam o giro enquanto o Coelho vira Ouro 100%.",
      spinErrorText: "Não foi possível girar o Coelho Lunar.",
      historyHighTag: "Lua Dourada",
    },
  },
};
