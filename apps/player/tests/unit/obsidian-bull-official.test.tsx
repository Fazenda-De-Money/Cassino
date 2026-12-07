// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ObsidianBullOfficialGame } from "@/components/obsidian-bull/ObsidianBullOfficialGame";
import {
  computeSpinGoldTransformProgress,
  evaluateObsidianBullGrid,
  INITIAL_IDLE_343_GRID,
  isHighPrizeGoldOutcome,
  resolveObsidianSpinDurationMs,
} from "@/lib/obsidian-bull/symbols";
import { spinObsidianBullRound } from "@/lib/server/arcade-round-engine";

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
});
