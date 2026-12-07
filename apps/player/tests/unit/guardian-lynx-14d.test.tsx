// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GuardianLynxExperience } from "@/components/guardian-lynx-14d/GuardianLynxExperience";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import {
  LYNX_SYMBOLS,
  mapEventBookTo3x3Grid,
  PAYLINES_3X3,
} from "@/lib/guardian-lynx-14d/symbols";

afterEach(() => {
  cleanup();
});

const FORBIDDEN_DASHBOARD_STRINGS = [
  "DOUBLE_CHERRY",
  "CHERRY | LEMON | CHERRY",
  "Condição atendida",
  "Combinação confirmada",
  "Cenário 1/2",
  "Três rolos WebGL prontos",
];

describe("Mission 14D Guardiao Lince Esmeralda 3x3", () => {
  it("mapeia EventBookV1 para grade simetrica 3x3 com 7 simbolos e 5 linhas", () => {
    expect(LYNX_SYMBOLS).toHaveLength(7);
    expect(PAYLINES_3X3).toHaveLength(5);

    const idle = mapEventBookTo3x3Grid(["CHERRY", "LEMON", "CHERRY"], true, 0);
    expect(idle.columns[0]).toHaveLength(3);
    expect(idle.columns[1]).toHaveLength(3);
    expect(idle.columns[2]).toHaveLength(3);
    expect(idle.winningLines).toHaveLength(0);
    expect(idle.fullGridSurge).toBe(false);

    const surgeWin = mapEventBookTo3x3Grid(["CHERRY", "LEMON", "CHERRY"], true, 1);
    expect(surgeWin.winningLines).toHaveLength(5);
    expect(surgeWin.fullGridSurge).toBe(true);
    expect(surgeWin.highlightedKeys.size).toBe(9);

    const regularWin = mapEventBookTo3x3Grid(["DIAMOND", "LEMON", "BELL"], true, 2);
    expect(regularWin.winningLines.length).toBeGreaterThanOrEqual(2);
    expect(regularWin.fullGridSurge).toBe(false);

    const lossGrid = mapEventBookTo3x3Grid(["LEMON", "BAR", "BELL"], false, 3);
    expect(lossGrid.winningLines).toHaveLength(0);
    expect(lossGrid.highlightedKeys.size).toBe(0);
  });

  it("renderiza interface limpa sem jargoes de laboratorio e exibe modal com 7 simbolos e overlay neutro", () => {
    const lynxSpec = ORIGINAL_FORTUNE_DEMOS.find((d) => d.slug === "guardian-lynx")!;
    render(<GuardianLynxExperience spec={lynxSpec} />);

    const surface = screen.getByTestId("guardian-lynx-stage-root");
    const visibleText = surface.textContent ?? "";
    for (const forbidden of FORBIDDEN_DASHBOARD_STRINGS) {
      expect(visibleText).not.toContain(forbidden);
    }

    expect(visibleText).toContain("DEMO FICTÍCIA");
    expect(screen.getByTestId("lab-credits-counter").textContent).toContain("1.000,00");
    expect(screen.getByTestId("lab-spin-btn")).toBeTruthy();

    fireEvent.click(screen.getByTestId("lynx-info-btn"));
    const modal = screen.getByTestId("lab-info-modal");
    expect(modal).toBeTruthy();
    for (const sym of LYNX_SYMBOLS) {
      expect(modal.textContent).toContain(sym.name);
    }
    expect(modal.textContent).toContain("5 Linhas de Leitura (3×3)");
    fireEvent.click(screen.getByRole("button", { name: "Fechar informações" }));

    fireEvent.click(screen.getByTestId("lynx-summary-btn"));
    expect(screen.getByTestId("neutral-result-overlay-14d2")).toBeTruthy();
  });
});
