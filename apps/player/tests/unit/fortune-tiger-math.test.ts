import { describe, expect, it } from "vitest";

import {
  TIGER_OUTCOME_COUNT,
  TIGER_SYMBOL_FILE,
  evaluateTigerWin,
  outcomeByGrid,
  randomTigerOutcome,
} from "@/lib/fortune-tiger-math";
import { FORTUNE_TIGER_OUTCOMES } from "@/lib/fortune-tiger-outcomes";

describe("fortune-tiger-math", () => {
  it("carrega a tabela completa gerada do serviço H5", () => {
    expect(FORTUNE_TIGER_OUTCOMES).toHaveLength(TIGER_OUTCOME_COUNT);
    expect(TIGER_OUTCOME_COUNT).toBeGreaterThanOrEqual(482);
    for (const outcome of FORTUNE_TIGER_OUTCOMES) {
      expect(outcome.orl).toHaveLength(9);
      for (const cell of outcome.orl) expect(TIGER_SYMBOL_FILE[cell]).toBeTruthy();
    }
  });

  it("todo desfecho aleatório é um desfecho da tabela", () => {
    const outcome = randomTigerOutcome();
    expect(FORTUNE_TIGER_OUTCOMES).toContainEqual(outcome);
  });

  it("casa um grade devolvido pelo Spin com o desfecho da tabela", () => {
    const outcome = FORTUNE_TIGER_OUTCOMES[3];
    expect(outcomeByGrid([...outcome.orl])).toBe(outcome);
    expect(outcomeByGrid([0, 0, 0, 0, 0, 0, 0, 0, 0])).toBeUndefined();
  });

  it("soma o prêmio linha a linha e conta os free spins", () => {
    const outcome = FORTUNE_TIGER_OUTCOMES[0]; // wp {5:[2,4,6]}, lw {5:6}, rwsp {5:10}
    const win = evaluateTigerWin(outcome, 2);
    expect(win.amount).toBeCloseTo(12);
    expect(win.freeSpins).toBe(10);
    expect(win.lines).toHaveLength(1);
    expect(win.lines[0].positions).toEqual([2, 4, 6]);
  });

  it("desfecho sem padrão vencedor não paga nada", () => {
    const semPremio = FORTUNE_TIGER_OUTCOMES.find((o) => Object.keys(o.wp).length === 0);
    if (semPremio) {
      const win = evaluateTigerWin(semPremio, 5);
      expect(win.amount).toBe(0);
      expect(win.freeSpins).toBe(0);
    }
  });
});