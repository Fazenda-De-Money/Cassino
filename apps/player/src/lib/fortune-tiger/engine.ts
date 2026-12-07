export type TigerSymbolId =
  | "tiger_wild"
  | "gold_ingot"
  | "jade_amulet"
  | "fortune_pouch"
  | "red_envelope"
  | "firecrackers"
  | "tangerine";

export type TigerCell = TigerSymbolId | null;

export type Tiger3x3Columns = readonly [
  readonly [TigerCell, TigerCell, TigerCell],
  readonly [TigerCell, TigerCell, TigerCell],
  readonly [TigerCell, TigerCell, TigerCell],
];

export interface TigerSymbolMeta {
  readonly id: TigerSymbolId;
  readonly name: string;
  readonly tierLabel: string;
  /** Multiplicador da linha expresso em centésimos sobre a APOSTA TOTAL (`lineStake = stake / 5`). */
  readonly lineMultiplierX100: number;
  readonly weight: number;
  readonly respinTargetWeight: number;
  readonly isWild: boolean;
  readonly webpSrc: string;
}

export interface TigerRespinStep {
  readonly columns: Tiger3x3Columns;
  readonly lockedKeys: string[];
  readonly newlyLockedKeys: string[];
}

export interface TigerGridSnapshot {
  readonly columns: Tiger3x3Columns;
  readonly winningLines: readonly number[];
  readonly highlightedKeys: ReadonlySet<string>;
}

export interface TigerGridEvaluation {
  readonly winningLines: number[];
  readonly highlightedKeys: string[];
  readonly baseMultiplierX100: number;
  readonly x10Multiplier: boolean;
  readonly totalMultiplierX100: number;
}

export interface TigerSpinOutcome {
  readonly columns: Tiger3x3Columns;
  readonly winningLines: number[];
  readonly highlightedKeys: string[];
  readonly baseMultiplierX100: number;
  readonly x10Multiplier: boolean;
  readonly totalMultiplierX100: number;
  readonly respinTriggered: boolean;
  readonly respinTargetSymbol: TigerSymbolId | null;
  readonly respinSteps: TigerRespinStep[];
}

export const TIGER_MAX_MULTIPLIER_X100 = 250000;

/** 5 linhas de pagamento 3×3 conforme especificação oficial (PDF p.8). */
export const TIGER_PAYLINES: readonly (readonly [number, number, number])[] = [
  [1, 1, 1], // Linha 1: Centro horizontal
  [0, 0, 0], // Linha 2: Topo horizontal
  [2, 2, 2], // Linha 3: Base horizontal
  [0, 1, 2], // Linha 4: Diagonal descendente
  [2, 1, 0], // Linha 5: Diagonal ascendente
] as const;

export const TIGER_SYMBOLS: readonly TigerSymbolMeta[] = [
  {
    id: "tiger_wild",
    name: "Tigre Wild",
    tierLabel: "Coringa · 250× linha (50× aposta)",
    lineMultiplierX100: 5000,
    weight: 4,
    respinTargetWeight: 0,
    isWild: true,
    webpSrc: "/art/imperial-tiger/symbols/tiger-wild.webp",
  },
  {
    id: "gold_ingot",
    name: "Lingote Imperial",
    tierLabel: "Relíquia 24K · 100× linha (20× aposta)",
    lineMultiplierX100: 2000,
    weight: 5,
    respinTargetWeight: 4,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/gold-ingot.webp",
  },
  {
    id: "jade_amulet",
    name: "Amuleto de Jade",
    tierLabel: "Talismã Real · 25× linha (5× aposta)",
    lineMultiplierX100: 500,
    weight: 8,
    respinTargetWeight: 9,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/jade-amulet.webp",
  },
  {
    id: "fortune_pouch",
    name: "Bolsa da Fortuna",
    tierLabel: "Tesouro Imperial · 10× linha (2× aposta)",
    lineMultiplierX100: 200,
    weight: 12,
    respinTargetWeight: 14,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/fortune-pouch.webp",
  },
  {
    id: "red_envelope",
    name: "Envelope Dourado",
    tierLabel: "Presente Real · 8× linha (1,6× aposta)",
    lineMultiplierX100: 160,
    weight: 14,
    respinTargetWeight: 20,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/red-envelope.webp",
  },
  {
    id: "firecrackers",
    name: "Fogos Imperiais",
    tierLabel: "Festa do Templo · 5× linha (1,0× aposta)",
    lineMultiplierX100: 100,
    weight: 17,
    respinTargetWeight: 25,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/firecrackers.webp",
  },
  {
    id: "tangerine",
    name: "Tangerina da Sorte",
    tierLabel: "Fruto Dourado · 3× linha (0,6× aposta)",
    lineMultiplierX100: 60,
    weight: 20,
    respinTargetWeight: 28,
    isWild: false,
    webpSrc: "/art/imperial-tiger/symbols/tangerine.webp",
  },
] as const;

export const TIGER_SYMBOL_BY_ID: Record<TigerSymbolId, TigerSymbolMeta> = Object.fromEntries(
  TIGER_SYMBOLS.map((s) => [s.id, s]),
) as Record<TigerSymbolId, TigerSymbolMeta>;

export const TIGER_SYMBOL_ORDER: readonly TigerSymbolId[] = TIGER_SYMBOLS.map((s) => s.id);

export const TIGER_WEIGHTED_STRIP: readonly TigerSymbolId[] = TIGER_SYMBOLS.flatMap((s) =>
  Array.from({ length: s.weight }, () => s.id),
);

export const TIGER_RESPIN_TARGET_STRIP: readonly TigerSymbolId[] = TIGER_SYMBOLS.flatMap((s) =>
  s.respinTargetWeight > 0 ? Array.from({ length: s.respinTargetWeight }, () => s.id) : [],
);

/** Grade inicial 3×3 convidativa sem nenhuma linha premiada em aberto. */
export const INITIAL_IDLE_TIGER_GRID: TigerGridSnapshot = {
  columns: [
    ["gold_ingot", "jade_amulet", "tangerine"],
    ["tiger_wild", "firecrackers", "red_envelope"],
    ["fortune_pouch", "tangerine", "firecrackers"],
  ],
  winningLines: [],
  highlightedKeys: new Set<string>(),
};

/**
 * Avalia grade 3×3 nas 5 linhas da Fortuna + Multiplicador oficial ×10:
 * o ×10 dispara sempre que todas as 9 células do tabuleiro participam de ganhos
 * (inclusive 3 linhas horizontais com símbolos diferentes, conforme PDF p.7).
 */
export function evaluateTiger3x3Grid(columns: Tiger3x3Columns): TigerGridEvaluation {
  const [col0, col1, col2] = columns;
  const winningLines: number[] = [];
  const highlightedSet = new Set<string>();
  let baseMultiplierX100 = 0;

  for (let i = 0; i < TIGER_PAYLINES.length; i += 1) {
    const [r0, r1, r2] = TIGER_PAYLINES[i]!;
    const s0 = col0[r0]!;
    const s1 = col1[r1]!;
    const s2 = col2[r2]!;
    if (!s0 || !s1 || !s2) continue;

    const base = [s0, s1, s2].find((s) => s !== "tiger_wild") ?? "tiger_wild";
    const matches = (s: TigerSymbolId) => s === base || s === "tiger_wild";
    if (matches(s0) && matches(s1) && matches(s2)) {
      winningLines.push(i + 1);
      highlightedSet.add(`0:${r0}`);
      highlightedSet.add(`1:${r1}`);
      highlightedSet.add(`2:${r2}`);
      baseMultiplierX100 += TIGER_SYMBOL_BY_ID[base].lineMultiplierX100;
    }
  }

  const x10Multiplier = highlightedSet.size === 9;
  const rawTotal = x10Multiplier ? baseMultiplierX100 * 10 : baseMultiplierX100;
  const totalMultiplierX100 = Math.min(TIGER_MAX_MULTIPLIER_X100, rawTotal);

  return {
    winningLines,
    highlightedKeys: [...highlightedSet],
    baseMultiplierX100,
    x10Multiplier,
    totalMultiplierX100,
  };
}

function cloneColumns(cols: readonly [TigerCell[], TigerCell[], TigerCell[]]): Tiger3x3Columns {
  return [
    [cols[0][0] ?? null, cols[0][1] ?? null, cols[0][2] ?? null],
    [cols[1][0] ?? null, cols[1][1] ?? null, cols[1][2] ?? null],
    [cols[2][0] ?? null, cols[2][1] ?? null, cols[2][2] ?? null],
  ];
}

function collectLockedKeys(cols: readonly [readonly TigerCell[], readonly TigerCell[], readonly TigerCell[]]): string[] {
  const keys: string[] = [];
  for (let c = 0; c < 3; c += 1) {
    for (let r = 0; r < 3; r += 1) {
      if (cols[c]![r] !== null) keys.push(`${c}:${r}`);
    }
  }
  return keys;
}

/**
 * Gera uma rodada completa do Tigre Imperial via gerador `nextInt` (CSPRNG no servidor):
 * - 8% de chance do Recurso Tigre da Fortuna (Hold-and-Spin com passos determinísticos)
 * - Caso normal: sorteia as 9 posições na fita ponderada e avalia as 5 linhas + ×10
 */
export function generateTigerSpinOutcome(
  nextInt: (min: number, maxExclusive: number) => number,
): TigerSpinOutcome {
  const drawStrip = () => TIGER_WEIGHTED_STRIP[nextInt(0, TIGER_WEIGHTED_STRIP.length)]!;
  const respinTriggered = nextInt(0, 100) < 8;

  if (!respinTriggered) {
    const columns: Tiger3x3Columns = [
      [drawStrip(), drawStrip(), drawStrip()],
      [drawStrip(), drawStrip(), drawStrip()],
      [drawStrip(), drawStrip(), drawStrip()],
    ];
    const evalRes = evaluateTiger3x3Grid(columns);
    return {
      columns,
      winningLines: evalRes.winningLines,
      highlightedKeys: evalRes.highlightedKeys,
      baseMultiplierX100: evalRes.baseMultiplierX100,
      x10Multiplier: evalRes.x10Multiplier,
      totalMultiplierX100: evalRes.totalMultiplierX100,
      respinTriggered: false,
      respinTargetSymbol: null,
      respinSteps: [],
    };
  }

  const targetSymbol = TIGER_RESPIN_TARGET_STRIP[nextInt(0, TIGER_RESPIN_TARGET_STRIP.length)]!;
  const work: [TigerCell[], TigerCell[], TigerCell[]] = [
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ];
  const steps: TigerRespinStep[] = [];

  // Passo 1 do Respin: abre ao menos 2 células com o símbolo selecionado ou Wild
  const firstNew: string[] = [];
  for (let c = 0; c < 3; c += 1) {
    for (let r = 0; r < 3; r += 1) {
      const roll = nextInt(0, 100);
      if (roll < 28) {
        work[c]![r] = targetSymbol;
        firstNew.push(`${c}:${r}`);
      } else if (roll < 32) {
        work[c]![r] = "tiger_wild";
        firstNew.push(`${c}:${r}`);
      }
    }
  }
  while (firstNew.length < 2) {
    const c = nextInt(0, 3);
    const r = nextInt(0, 3);
    if (work[c]![r] === null) {
      work[c]![r] = targetSymbol;
      firstNew.push(`${c}:${r}`);
    }
  }
  steps.push({
    columns: cloneColumns(work),
    lockedKeys: collectLockedKeys(work),
    newlyLockedKeys: firstNew,
  });

  // Passos seguintes: continua girando posições vazias enquanto cair >= 1 símbolo e não preencher 9/9
  let lockedCount = firstNew.length;
  while (lockedCount < 9 && steps.length < 12) {
    const newlyLocked: string[] = [];
    for (let c = 0; c < 3; c += 1) {
      for (let r = 0; r < 3; r += 1) {
        if (work[c]![r] !== null) continue;
        const roll = nextInt(0, 100);
        if (roll < 15) {
          work[c]![r] = targetSymbol;
          newlyLocked.push(`${c}:${r}`);
          lockedCount += 1;
        } else if (roll < 18) {
          work[c]![r] = "tiger_wild";
          newlyLocked.push(`${c}:${r}`);
          lockedCount += 1;
        }
      }
    }
    const lockedKeys = collectLockedKeys(work);
    steps.push({
      columns: cloneColumns(work),
      lockedKeys,
      newlyLockedKeys: newlyLocked,
    });
    if (newlyLocked.length === 0 || lockedCount >= 9) {
      break;
    }
  }

  const finalColumns = cloneColumns(work);
  const evalRes = evaluateTiger3x3Grid(finalColumns);

  return {
    columns: finalColumns,
    winningLines: evalRes.winningLines,
    highlightedKeys: evalRes.highlightedKeys,
    baseMultiplierX100: evalRes.baseMultiplierX100,
    x10Multiplier: evalRes.x10Multiplier,
    totalMultiplierX100: evalRes.totalMultiplierX100,
    respinTriggered: true,
    respinTargetSymbol: targetSymbol,
    respinSteps: steps,
  };
}

export function isTigerGoldOutcome(
  won: boolean,
  multiplierX100: number,
  respinTriggered: boolean,
  x10Multiplier: boolean,
): boolean {
  return respinTriggered || x10Multiplier || (won && multiplierX100 >= 500);
}

export function resolveTigerSpinDurationMs(highPrizeGold: boolean, quickSpin: boolean): number {
  if (highPrizeGold) return quickSpin ? 1350 : 2100;
  return quickSpin ? 720 : 1280;
}

export function resolveTigerRespinStepDurationMs(quickSpin: boolean): number {
  return quickSpin ? 520 : 920;
}
