import {
  FORTUNE_TIGER_OUTCOMES,
  type FortuneTigerOutcome,
} from "@/lib/fortune-tiger-outcomes";

// Índice de símbolo da tabela (orl) -> arquivo em /art/imperial-tiger/symbols.
// A tabela usa 0,2,3,4,5,6,7; 1 e 8 não aparecem no grade.
export const TIGER_SYMBOL_FILE: Record<number, string> = {
  0: "tangerine",
  2: "red-envelope",
  3: "fortune-pouch",
  4: "jade-amulet",
  5: "firecrackers",
  6: "gold-ingot",
  7: "tiger-wild",
};

export const TIGER_SYMBOL_LABEL: Record<number, string> = {
  0: "Laranja da sorte",
  2: "Envelope vermelho",
  3: "Bolsa da fortuna",
  4: "Amuleto de jade",
  5: "Fogos",
  6: "Lingote de ouro",
  7: "Tigre (wild)",
};

export const TIGER_OUTCOME_COUNT = FORTUNE_TIGER_OUTCOMES.length;

export function randomTigerOutcome(rand: () => number = Math.random): FortuneTigerOutcome {
  return FORTUNE_TIGER_OUTCOMES[Math.floor(rand() * FORTUNE_TIGER_OUTCOMES.length)];
}

/** Casa um grade 9 células (coluna-major) com o desfecho da tabela — usado pra
 *  mostrar o prêmio do Spin que o serviço devolveu, sem duplicar a matemática. */
export function outcomeByGrid(grid: number[]): FortuneTigerOutcome | undefined {
  const key = grid.join(",");
  return FORTUNE_TIGER_OUTCOMES.find((outcome) => outcome.orl.join(",") === key);
}

export interface TigerWinLine {
  symbol: number;
  positions: number[];
  multiplier: number;
}

export interface TigerWin {
  amount: number;
  lines: TigerWinLine[];
  freeSpins: number;
}

export function evaluateTigerWin(
  outcome: FortuneTigerOutcome,
  bet: number,
): TigerWin {
  const lines: TigerWinLine[] = [];
  let amount = 0;
  let freeSpins = 0;
  for (const [key, positions] of Object.entries(outcome.wp)) {
    const multiplier = outcome.lw[key] ?? 0;
    amount += multiplier * bet;
    lines.push({ symbol: outcome.orl[positions[0]] ?? 0, positions, multiplier });
    freeSpins += outcome.rwsp[key] ?? 0;
  }
  return { amount, lines, freeSpins };
}