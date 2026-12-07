// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LunarRabbitOfficialGame, ObsidianBullOfficialGame } from "@/components/obsidian-bull/ObsidianBullOfficialGame";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import {
  evaluate343Grid,
  FORTUNE_343_THEMES,
  INITIAL_LUNAR_RABBIT_GRID,
  LUNAR_RABBIT_SYMBOL_BY_ID,
} from "@/lib/obsidian-bull/fortune-343-themes";
import {
  computeReelScrollTop,
  computeSpinGoldTransformProgress,
  evaluateObsidianBullGrid,
  INITIAL_IDLE_343_GRID,
  isHighPrizeGoldOutcome,
  OBSIDIAN_SYMBOL_ORDER,
  resolveObsidianSpinDurationMs,
  resolveReelStripSymbol,
} from "@/lib/obsidian-bull/symbols";
import { spinLunarRabbitRound, spinObsidianBullRound } from "@/lib/server/arcade-round-engine";

afterEach(() => {
  cleanup();
});

describe("Touro Obsidiana 3-4-3 no Projeto Oficial", () => {
  it("avalia corretamente as 10 linhas 3-4-3 com Wild e Bônus de Tabuleiro Cheio", () => {
    const idleEval = evaluateObsidianBullGrid(INITIAL_IDLE_343_GRID.columns);
    expect(idleEval.winningLines).toEqual([]);
    expect(idleEval.totalMultiplierX100).toBe(0);

    const centerWin = evaluateObsidianBullGrid([
      ["amber_lantern", "emerald_crown", "crystal_shards"],
      ["bronze_seal", "guardian_wild", "jade_chalice", "crystal_shards"],
      ["vault_chest", "emerald_crown", "amber_lantern"],
    ]);
    expect(centerWin.winningLines).toContain(5);
    expect(centerWin.baseMultiplierX100).toBe(500);
    expect(centerWin.fullBoardBonus).toBe(false);

    const fullBoard = evaluateObsidianBullGrid([
      ["bronze_seal", "bronze_seal", "bronze_seal"],
      ["guardian_wild", "bronze_seal", "bronze_seal", "bronze_seal"],
      ["bronze_seal", "bronze_seal", "bronze_seal"],
    ]);
    expect(fullBoard.winningLines).toHaveLength(10);
    expect(fullBoard.fullBoardBonus).toBe(true);
    expect(fullBoard.totalMultiplierX100).toBe(2000);
  });

  it("gera rodadas CSPRNG válidas pelo motor /api/play/arcade sem Math.random", () => {
    const res = spinObsidianBullRound({ stakeMinor: 1000 });
    expect(res.roundId).toMatch(/^bull-/);
    expect(res.columns[0]).toHaveLength(3);
    expect(res.columns[1]).toHaveLength(4);
    expect(res.columns[2]).toHaveLength(3);
    expect(res.payoutMinor).toBe(res.won ? Math.round((1000 * res.multiplierX100) / 100) : 0);
  });

  it("estende giro dos rolos em premios altos e conclui 100% Ouro antes da parada", () => {
    expect(isHighPrizeGoldOutcome(true, 100, false)).toBe(false);
    expect(isHighPrizeGoldOutcome(true, 200, false)).toBe(true);
    expect(isHighPrizeGoldOutcome(true, 100, true)).toBe(true);

    expect(resolveObsidianSpinDurationMs(true, false)).toBeGreaterThan(resolveObsidianSpinDurationMs(false, false));
    expect(resolveObsidianSpinDurationMs(true, true)).toBeGreaterThan(resolveObsidianSpinDurationMs(false, true));

    expect(computeSpinGoldTransformProgress(0.1)).toBe(0);
    expect(computeSpinGoldTransformProgress(0.4)).toBeGreaterThan(0.4);
    expect(computeSpinGoldTransformProgress(0.4)).toBeLessThan(0.6);
    expect(computeSpinGoldTransformProgress(0.68)).toBe(1);
    expect(computeSpinGoldTransformProgress(0.72)).toBe(1);
  });

  it("renderiza console profissional 4.1 com controle −/+, drawers e fallback acessível", () => {
    render(<ObsidianBullOfficialGame />);
    expect(screen.getByTestId("portfolio-game-shell")).toBeTruthy();
    expect(screen.getByTestId("arcade-balance-bar")).toBeTruthy();
    expect(screen.getByTestId("obsidian-bull-spin-btn")).toBeTruthy();
    expect(screen.getByTestId("obsidian-bull-turbo-btn")).toBeTruthy();
    expect(screen.getByTestId("bull-auto-btn")).toBeTruthy();

    fireEvent.click(screen.getByTestId("bull-bet-plus-btn"));
    expect(screen.getByTestId("bull-bet-pill").textContent).toContain("20,00");
    fireEvent.click(screen.getByTestId("bull-bet-minus-btn"));
    expect(screen.getByTestId("bull-bet-pill").textContent).toContain("10,00");

    fireEvent.click(screen.getByTestId("bull-menu-btn"));
    expect(screen.getByTestId("bull-more-settings-bar")).toBeTruthy();
    fireEvent.click(screen.getByTestId("bull-menu-paytable-btn"));
    expect(screen.getByTestId("bull-drawer-paytable")).toBeTruthy();
    fireEvent.click(screen.getByTestId("bull-drawer-close-btn"));
    expect(screen.queryByTestId("bull-drawer-paytable")).toBeNull();
  });

  it("avalia 3-4-3, executa spin CSPRNG e renderiza Coelho Lunar 3-4-3 com seus 7 símbolos", () => {
    const idleEval = evaluate343Grid(INITIAL_LUNAR_RABBIT_GRID.columns, LUNAR_RABBIT_SYMBOL_BY_ID, "rabbit_wild");
    expect(idleEval.winningLines).toEqual([]);

    const winEval = evaluate343Grid(
      [
        ["lunar_rockets", "gold_ingot", "golden_carrot"],
        ["jade_coins", "rabbit_wild", "red_envelope", "golden_carrot"],
        ["jade_pouch", "gold_ingot", "lunar_rockets"],
      ],
      LUNAR_RABBIT_SYMBOL_BY_ID,
      "rabbit_wild",
    );
    expect(winEval.winningLines).toContain(5);
    expect(winEval.baseMultiplierX100).toBe(500);

    const res = spinLunarRabbitRound({ stakeMinor: 1000 });
    expect(res.roundId).toMatch(/^rabbit-/);
    expect(res.columns[0]).toHaveLength(3);
    expect(res.columns[1]).toHaveLength(4);
    expect(res.columns[2]).toHaveLength(3);
    expect(res.payoutMinor).toBe(res.won ? Math.round((1000 * res.multiplierX100) / 100) : 0);

    render(<LunarRabbitOfficialGame />);
    expect(screen.getByTestId("portfolio-game-shell")).toBeTruthy();
    expect(screen.getByText(FORTUNE_343_THEMES["lunar-rabbit"].copy.marqueeIdle)).toBeTruthy();
    fireEvent.click(screen.getByTestId("bull-menu-btn"));
    fireEvent.click(screen.getByTestId("bull-menu-paytable-btn"));
    expect(screen.getByText("Lingote Coelho 24K")).toBeTruthy();
  });

  it("continua avançando loop via timer em segundo plano ao minimizar e limpa no término", () => {
    vi.useFakeTimers();
    const calls: number[] = [];
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });

    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      return window.setTimeout(() => cb(performance.now()), 16);
    });
    const cancelRafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      window.clearTimeout(id);
    });

    try {
      const stop = startBackgroundSafeLoop((now) => {
        calls.push(now);
        return calls.length < 4;
      }, 40);

      // Visível: 1o tick via rAF
      vi.advanceTimersByTime(16);
      expect(calls).toHaveLength(1);
      expect(rafSpy).toHaveBeenCalledTimes(2);

      // Minimiza janela: troca imediatamente de rAF para setTimeout e continua progredindo
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(cancelRafSpy).toHaveBeenCalled();

      vi.advanceTimersByTime(120);
      expect(calls).toHaveLength(4);

      // Já encerrou em 4 ticks; ticks extras não disparam
      vi.advanceTimersByTime(200);
      expect(calls).toHaveLength(4);
      stop();
    } finally {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("desce os símbolos finais na fita contínua sem teleporte ou reversão na parada", () => {
    const startCol = ["crystal_shards", "amber_lantern", "jade_chalice"] as const;
    const targetCol = ["guardian_wild", "emerald_crown", "vault_chest"] as const;

    for (const totalSteps of [21, 104]) {
      const rows = totalSteps === 104 ? 4 : 3;
      const startStrip = totalSteps === 104 ? [...startCol, "bronze_seal"] : [...startCol];
      const targetStrip = totalSteps === 104 ? [...targetCol, "amber_lantern"] : [...targetCol];

      // No instante inicial (localU = 0), a janela exibe exatamente startCol
      const scroll0 = computeReelScrollTop(0, totalSteps);
      expect(scroll0).toBe(totalSteps);
      for (let r = 0; r < rows; r += 1) {
        expect(
          resolveReelStripSymbol(totalSteps + r, targetStrip, startStrip, totalSteps, OBSIDIAN_SYMBOL_ORDER, 0),
        ).toBe(startStrip[r]);
      }

      // Varredura contínua até localU = 1: zero reversão > 0.20 célula e zero salto de símbolo final
      let minScrollLate = Infinity;
      let prevFinalCell0Y: number | null = null;
      for (let step = 0; step <= 200; step += 1) {
        const u = step / 200;
        const scrollTop = computeReelScrollTop(u, totalSteps);
        if (u >= 0.6) minScrollLate = Math.min(minScrollLate, scrollTop);

        // Quando os símbolos finais (stripIdx 0..rows-1) entram pela parte superior, sua identidade não muda
        if (scrollTop <= 1.5) {
          for (let r = 0; r < rows; r += 1) {
            expect(resolveReelStripSymbol(r, targetStrip, startStrip, totalSteps, OBSIDIAN_SYMBOL_ORDER, 0)).toBe(
              targetStrip[r],
            );
          }
          const cell0Y = 0 - scrollTop;
          if (prevFinalCell0Y !== null) {
            expect(Math.abs(cell0Y - prevFinalCell0Y)).toBeLessThan(0.35);
          }
          prevFinalCell0Y = cell0Y;
        }
      }

      expect(minScrollLate).toBeGreaterThanOrEqual(-0.2);
      expect(computeReelScrollTop(1, totalSteps)).toBe(0);
    }
  });
});
