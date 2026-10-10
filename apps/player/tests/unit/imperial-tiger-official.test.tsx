// @vitest-environment jsdom
import { randomInt } from "node:crypto";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ImperialTigerOfficialGame } from "@/components/fortune-tiger/ImperialTigerOfficialGame";
import {
  evaluateTiger3x3Grid,
  generateTigerSpinOutcome,
  INITIAL_IDLE_TIGER_GRID,
  TIGER_MAX_MULTIPLIER_X100,
  TIGER_SYMBOL_ORDER,
} from "@/lib/fortune-tiger/engine";
import { computeReelScrollTop, resolveReelStripSymbol } from "@/lib/obsidian-bull/symbols";
import { spinImperialTigerRound } from "@/lib/server/arcade-round-engine";

afterEach(() => {
  cleanup();
});

describe("Tigre Imperial 3×3 (Fortune Tiger Spec)", () => {
  it("avalia corretamente as 5 linhas de pagamento e substituição por Tigre Wild", () => {
    const idleEval = evaluateTiger3x3Grid(INITIAL_IDLE_TIGER_GRID.columns);
    expect(idleEval.winningLines).toEqual([]);
    expect(idleEval.x10Multiplier).toBe(false);
    expect(idleEval.totalMultiplierX100).toBe(0);

    // Linha 1 (centro [1,1,1]) + Diagonal descendente [0,1,2]
    const winEval = evaluateTiger3x3Grid([
      ["gold_ingot", "jade_amulet", "tangerine"],
      ["fortune_pouch", "tiger_wild", "red_envelope"],
      ["firecrackers", "jade_amulet", "gold_ingot"],
    ]);
    expect(winEval.winningLines).toEqual([1, 4]);
    expect(winEval.baseMultiplierX100).toBe(500 + 2000);
    expect(winEval.x10Multiplier).toBe(false);
    expect(winEval.totalMultiplierX100).toBe(2500);
  });

  it("ativa multiplicador ×10 com 3 linhas horizontais diferentes e atinge teto de 2500× com 9 Wilds", () => {
    // 3 linhas horizontais com símbolos diferentes envolvendo as 9 células (PDF p.7)
    const threeRowsDiff = evaluateTiger3x3Grid([
      ["tangerine", "firecrackers", "jade_amulet"],
      ["tangerine", "firecrackers", "jade_amulet"],
      ["tangerine", "firecrackers", "jade_amulet"],
    ]);
    expect(threeRowsDiff.winningLines).toEqual([1, 2, 3]);
    expect(threeRowsDiff.highlightedKeys).toHaveLength(9);
    expect(threeRowsDiff.x10Multiplier).toBe(true);
    expect(threeRowsDiff.baseMultiplierX100).toBe(60 + 100 + 500);
    expect(threeRowsDiff.totalMultiplierX100).toBe((60 + 100 + 500) * 10);

    // Tabuleiro cheio com 9 Wilds => 5 linhas * 50× * 10 = 2500×
    const allWild = evaluateTiger3x3Grid([
      ["tiger_wild", "tiger_wild", "tiger_wild"],
      ["tiger_wild", "tiger_wild", "tiger_wild"],
      ["tiger_wild", "tiger_wild", "tiger_wild"],
    ]);
    expect(allWild.winningLines).toEqual([1, 2, 3, 4, 5]);
    expect(allWild.x10Multiplier).toBe(true);
    expect(allWild.totalMultiplierX100).toBe(TIGER_MAX_MULTIPLIER_X100);
  });

  it("executa Respin Tigre da Fortuna com travamento monotônico e parada ao zerar novos ou completar 9/9", () => {
    let sawRespin = false;
    for (let i = 0; i < 400; i += 1) {
      const outcome = generateTigerSpinOutcome((min, max) => randomInt(min, max));
      expect(outcome.totalMultiplierX100).toBeLessThanOrEqual(TIGER_MAX_MULTIPLIER_X100);
      if (!outcome.respinTriggered) continue;
      sawRespin = true;
      expect(outcome.respinTargetSymbol).not.toBeNull();
      expect(outcome.respinTargetSymbol).not.toBe("tiger_wild");
      expect(outcome.respinSteps.length).toBeGreaterThanOrEqual(1);

      let prevLocked = new Set<string>();
      for (let s = 0; s < outcome.respinSteps.length; s += 1) {
        const step = outcome.respinSteps[s]!;
        for (const k of prevLocked) {
          expect(step.lockedKeys).toContain(k);
        }
        for (let c = 0; c < 3; c += 1) {
          for (let r = 0; r < 3; r += 1) {
            const sym = step.columns[c]![r];
            expect(sym === null || sym === outcome.respinTargetSymbol || sym === "tiger_wild").toBe(true);
          }
        }
        prevLocked = new Set(step.lockedKeys);
        if (s > 0 && (step.newlyLockedKeys.length === 0 || step.lockedKeys.length === 9)) {
          expect(s).toBe(outcome.respinSteps.length - 1);
        }
      }
      break;
    }
    expect(sawRespin).toBe(true);
  });

  it("gera rodadas CSPRNG via spinImperialTigerRound com integridade de payout", () => {
    const res = spinImperialTigerRound({ stakeMinor: 1000 });
    expect(res.roundId).toMatch(/^tiger-/);
    expect(res.columns).toHaveLength(3);
    expect(res.columns[0]).toHaveLength(3);
    expect(res.columns[1]).toHaveLength(3);
    expect(res.columns[2]).toHaveLength(3);
    expect(res.payoutMinor).toBe(res.won ? Math.round((1000 * res.multiplierX100) / 100) : 0);
  });

  it("garante continuidade física anti-teleporte na fita 3×3 durante parada dos rolos", () => {
    const startCol = ["gold_ingot", "jade_amulet", "tangerine"] as const;
    const targetCol = ["tiger_wild", "red_envelope", "firecrackers"] as const;
    const totalSteps = 21;

    expect(computeReelScrollTop(0, totalSteps)).toBe(totalSteps);
    expect(computeReelScrollTop(1, totalSteps)).toBe(0);

    for (let row = 0; row < 3; row += 1) {
      expect(resolveReelStripSymbol(row, targetCol, startCol, totalSteps, TIGER_SYMBOL_ORDER, 0)).toBe(targetCol[row]);
      expect(resolveReelStripSymbol(totalSteps + row, targetCol, startCol, totalSteps, TIGER_SYMBOL_ORDER, 0)).toBe(
        startCol[row],
      );
    }

    const scrollAt97 = computeReelScrollTop(0.97, totalSteps);
    expect(scrollAt97).toBeLessThan(0.5);
    expect(scrollAt97).toBeGreaterThan(-0.2);
  });

  it("renderiza Tigre Imperial 3×3 com console carmesim, apostas e tabela oficial", () => {
    render(<ImperialTigerOfficialGame />);
    expect(screen.getByTestId("portfolio-game-shell")).toBeTruthy();
    expect(screen.getByTestId("obsidian-bull-spin-btn")).toBeTruthy();
    expect(screen.getByText("5 LINHAS · TIGRE DA FORTUNA ×10")).toBeTruthy();

    fireEvent.click(screen.getByTestId("bull-bet-plus-btn"));
    expect(screen.getByTestId("bull-bet-pill").textContent).toContain("20,00");

    fireEvent.click(screen.getByTestId("bull-menu-btn"));
    fireEvent.click(screen.getByTestId("bull-menu-paytable-btn"));
    expect(screen.getByTestId("bull-drawer-paytable")).toBeTruthy();
    expect(screen.getByText("Tabela de Pagamentos · 3×3")).toBeTruthy();
    expect(screen.getByText("Tigre Wild")).toBeTruthy();
    expect(screen.getByText("Tangerina da Sorte")).toBeTruthy();
  });
});
