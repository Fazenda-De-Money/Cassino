// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmeraldStageWorkspace } from "@/components/presentation-05d/EmeraldStageWorkspace";
import { computeRouletteTargetAngle, getRouletteColor } from "@/lib/renderer/types";

afterEach(() => {
  cleanup();
});

describe("Presentation Game Renderer SDK (Integrado Esmeralda)", () => {
  it("calcula exatamente ângulo e cor da roleta europeia sem near-miss", () => {
    expect(getRouletteColor(0)).toBe("GREEN");
    expect(getRouletteColor(32)).toBe("RED");
    expect(getRouletteColor(17)).toBe("BLACK");
    expect(computeRouletteTargetAngle(0)).toBe(0);
    expect(computeRouletteTargetAngle(32)).toBeCloseTo(360 / 37, 2);
  });

  it("renderiza palco em modo embutido com fallback SVG estrito sob CSP para cilindros", () => {
    render(<EmeraldStageWorkspace initialModelId="slots_3x1" embedded />);
    expect(screen.getByTestId("fallback-active-notice").textContent).toMatch(/CSP estrita/i);
    fireEvent.click(screen.getByTestId("toggle-reduced-motion-btn"));
    expect(screen.getByTestId("emerald-presentation-stage").getAttribute("data-reduced-motion")).toBe("true");
  });

  it("permite iniciar apresentação do Dado D6 e exibe aviso explícito de fixture sintética", () => {
    render(<EmeraldStageWorkspace initialModelId="dice" embedded />);
    expect(screen.getByTestId("data-source-badge").textContent).toContain("SYNTHETIC_FIXTURE");
    expect(screen.getByTestId("emerald-dice-stage")).toBeTruthy();
  });
});
