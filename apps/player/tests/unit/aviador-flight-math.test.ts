import { describe, expect, it } from "vitest";
import {
  AVIADOR_STAKE_STEPS_MINOR,
  buildCurveGeometry,
  chartScaleFor,
  formatMultiplierX100,
  msToReachX100,
  multiplierX100At,
  payoutForX100,
  stepAutoTarget,
  stepStake,
  yAxisTicksX100,
} from "@/lib/aviador/flight-math";

describe("Aviador Esmeralda — curva exp_v1 em paridade com o Game Engine", () => {
  // Valores gerados por engine.CrashMultiplierX100At / engine.CrashMsToReach (Go).
  it("reproduz o multiplicador truncado do motor", () => {
    const table: Array<[number, number]> = [
      [0, 100], [1, 100], [83, 101], [1000, 112], [5776, 199], [5777, 200], [19188, 999], [60000, 133943], [76400, 958543],
    ];
    for (const [ms, x100] of table) expect(multiplierX100At(ms)).toBe(x100);
  });

  it("reproduz o primeiro milissegundo em que cada multiplicador é alcançado", () => {
    const table: Array<[number, number]> = [
      [101, 83], [110, 795], [150, 3379], [200, 5777], [250, 7636], [1000, 19189], [10000, 38377], [960000, 76413],
    ];
    for (const [x100, ms] of table) expect(msToReachX100(x100)).toBe(ms);
  });

  it("formata multiplicador e prêmio só com aritmética inteira", () => {
    expect(formatMultiplierX100(342)).toBe("3,42×");
    expect(formatMultiplierX100(101)).toBe("1,01×");
    expect(formatMultiplierX100(960000)).toBe("9.600,00×");
    expect(payoutForX100(5000, 342)).toBe(17100);
    expect(payoutForX100(100, 101)).toBe(101);
  });

  it("anda pelos degraus de aposta e de alvo sem sair dos limites", () => {
    expect(stepStake(1000, 1)).toBe(2000);
    expect(stepStake(1000, -1)).toBe(500);
    expect(stepStake(AVIADOR_STAKE_STEPS_MINOR[0], -1)).toBe(AVIADOR_STAKE_STEPS_MINOR[0]);
    expect(stepStake(100_000, 1)).toBe(100_000);
    expect(stepAutoTarget(200, 1)).toBe(250);
    expect(stepAutoTarget(110, -1)).toBe(110);
  });

  it("mantém a ponta da curva dentro da área do gráfico com folga para o avião", () => {
    const box = { left: 52, right: 336, top: 96, bottom: 302 };
    for (const ms of [0, 500, 5777, 20000, 76000]) {
      const top = 100 * Math.exp(0.00012 * ms);
      const scale = chartScaleFor(ms, top);
      const geo = buildCurveGeometry(box, scale, ms);
      expect(geo.tip.x).toBeGreaterThanOrEqual(box.left);
      expect(geo.tip.x).toBeLessThanOrEqual(box.left + 0.76 * (box.right - box.left));
      expect(geo.tip.y).toBeGreaterThanOrEqual(box.top);
      expect(geo.tip.y).toBeLessThanOrEqual(box.bottom);
      expect(geo.angleDeg).toBeLessThanOrEqual(-6);
      expect(geo.angleDeg).toBeGreaterThanOrEqual(-48);
    }
  });

  it("gera marcas do eixo começando em 1,00× e em passos uniformes", () => {
    for (const yMax of [200, 260, 700, 13000, 1_200_000]) {
      const ticks = yAxisTicksX100(yMax);
      expect(ticks[0]).toBe(100);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(12);
      const step = ticks[1]! - ticks[0]!;
      ticks.forEach((t, i) => expect(t).toBe(100 + i * step));
      expect(ticks[ticks.length - 1]!).toBeLessThanOrEqual(yMax);
    }
  });
});
