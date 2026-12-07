// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ObsidianBullExperience } from "@/components/obsidian-bull-13d3/ObsidianBullExperience";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import {
  mapEventBookTo343Grid,
  OBSIDIAN_SYMBOLS,
  PAYLINES_343,
} from "@/lib/obsidian-bull-13d3/symbols";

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

describe("Mission 13D.3 Touro Obsidiana 3-4-3", () => {
  it("mapeia EventBookV1 para grade 3-4-3 deterministica com 7 simbolos e 10 linhas", () => {
    expect(OBSIDIAN_SYMBOLS).toHaveLength(7);
    expect(PAYLINES_343).toHaveLength(10);

    const idle = mapEventBookTo343Grid(["CHERRY", "LEMON", "CHERRY"], true, 0);
    expect(idle.columns[0]).toHaveLength(3);
    expect(idle.columns[1]).toHaveLength(4);
    expect(idle.columns[2]).toHaveLength(3);
    expect(idle.winningLines).toHaveLength(0);

    const winGrid = mapEventBookTo343Grid(["CHERRY", "LEMON", "CHERRY"], true, 1);
    expect(winGrid.winningLines.length).toBeGreaterThanOrEqual(1);
    expect(winGrid.highlightedKeys.size).toBeGreaterThanOrEqual(3);

    const lossGrid = mapEventBookTo343Grid(["LEMON", "BAR", "BELL"], false, 2);
    expect(lossGrid.winningLines).toHaveLength(0);
    expect(lossGrid.highlightedKeys.size).toBe(0);
  });

  it("renderiza interface limpa sem jargoes de laboratorio e exibe modal com 7 simbolos", () => {
    const bullSpec = ORIGINAL_FORTUNE_DEMOS.find((d) => d.slug === "obsidian-bull")!;
    render(<ObsidianBullExperience spec={bullSpec} />);

    const surface = screen.getByTestId("obsidian-bull-stage-root");
    const visibleText = surface.textContent ?? "";
    for (const forbidden of FORBIDDEN_DASHBOARD_STRINGS) {
      expect(visibleText).not.toContain(forbidden);
    }

    expect(visibleText).toContain("DEMO FICTÍCIA");
    expect(screen.getByTestId("lab-credits-counter").textContent).toContain("1.000,00");
    expect(screen.getByTestId("lab-spin-btn")).toBeTruthy();

    fireEvent.click(screen.getByTestId("obsidian-info-btn"));
    const modal = screen.getByTestId("lab-info-modal");
    expect(modal).toBeTruthy();
    for (const sym of OBSIDIAN_SYMBOLS) {
      expect(modal.textContent).toContain(sym.name);
    }
    expect(modal.textContent).toContain("10 Linhas de Leitura (3-4-3)");
  });
});
