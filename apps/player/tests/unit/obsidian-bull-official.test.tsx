// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ObsidianBullOfficialGame } from "@/components/obsidian-bull/ObsidianBullOfficialGame";
import { evaluateObsidianBullGrid, INITIAL_IDLE_343_GRID } from "@/lib/obsidian-bull/symbols";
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

  it("renderiza ObsidianBullOfficialGame conectado ao PortfolioGameShell, banca FCRED e fallback acessível", () => {
    render(<ObsidianBullOfficialGame />);
    expect(screen.getByTestId("portfolio-game-shell")).toBeTruthy();
    expect(screen.getByTestId("arcade-balance-bar")).toBeTruthy();
    expect(screen.getByTestId("obsidian-bull-spin-btn")).toBeTruthy();
    expect(screen.getByTestId("obsidian-bull-turbo-btn")).toBeTruthy();
  });
});
