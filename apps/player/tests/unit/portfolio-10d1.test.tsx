// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrashVisualDemo } from "@/components/portfolio-10d1/demos/CrashVisualDemo";
import { JackpotVisualDemo } from "@/components/portfolio-10d1/demos/JackpotVisualDemo";
import { MinesVisualDemo } from "@/components/portfolio-10d1/demos/MinesVisualDemo";
import { WheelVisualDemo } from "@/components/portfolio-10d1/demos/WheelVisualDemo";
import { PORTFOLIO_8_GAMES } from "@/lib/portfolio-10d1/portfolio-catalog";

function mockReducedMotion(enabled: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: enabled && query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Mission 10D.1 Portfolio Catalog & Visual Demos", () => {
  it("expõe exatamente 8 interfaces (4 IMPLEMENTED + 4 VISUAL_DEMO)", () => {
    expect(PORTFOLIO_8_GAMES).toHaveLength(8);
    expect(PORTFOLIO_8_GAMES.filter((g) => g.kind === "IMPLEMENTED")).toHaveLength(4);
    expect(PORTFOLIO_8_GAMES.filter((g) => g.kind === "VISUAL_DEMO")).toHaveLength(4);
  });

  it("MinesVisualDemo revela gemas no tabuleiro 5x5 e abre modal acessível", () => {
    mockReducedMotion(false);
    render(<MinesVisualDemo />);
    fireEvent.click(screen.getByTestId("mines-tile-0"));
    expect(screen.getByTestId("portfolio-outcome-bar").textContent).toContain("1 gemas reveladas");

    fireEvent.click(screen.getByTestId("portfolio-info-btn"));
    expect(screen.getByTestId("portfolio-info-modal")).toBeTruthy();
    fireEvent.click(screen.getByTestId("portfolio-fallback-toggle"));
    expect(screen.getByTestId("mines-fallback")).toBeTruthy();
  });

  it("WheelVisualDemo conclui giro no setor alvo em modo reduzido e exibe fallback", () => {
    mockReducedMotion(true);
    render(<WheelVisualDemo />);
    fireEvent.click(screen.getByTestId("portfolio-primary-cta"));
    expect(screen.getByTestId("portfolio-outcome-bar").textContent).toContain("4×");

    fireEvent.click(screen.getByTestId("portfolio-info-btn"));
    fireEvent.click(screen.getByTestId("portfolio-fallback-toggle"));
    expect(screen.getByTestId("wheel-fallback")).toBeTruthy();
  });

  it("CrashVisualDemo atinge parada fixa sem botão de cashout ou aposta", () => {
    mockReducedMotion(true);
    render(<CrashVisualDemo />);
    fireEvent.click(screen.getByTestId("portfolio-primary-cta"));
    expect(screen.getByTestId("portfolio-outcome-bar").textContent).toContain("2.40×");
    expect(screen.queryByText(/cashout|sacar|apostar/i)).toBeNull();
  });

  it("JackpotVisualDemo seleciona grupo simbólico sem textos monetários", () => {
    mockReducedMotion(true);
    const { container } = render(<JackpotVisualDemo />);
    fireEvent.click(screen.getByTestId("portfolio-primary-cta"));
    expect(screen.getByTestId("portfolio-outcome-bar").textContent).toContain("Grupo Esmeralda");
    expect(container.textContent).not.toMatch(/R\$|\$|BRL|USD/);
  });
});
