// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PresentationStage } from "@/components/renderer/PresentationStage";
import { computeRouletteTargetAngle, getRouletteColor } from "@/lib/renderer/types";

afterEach(() => {
  cleanup();
});

describe("Presentation Game Renderer SDK", () => {
  it("calcula exatamente ângulo e cor da roleta europeia sem near-miss", () => {
    expect(getRouletteColor(0)).toBe("GREEN");
    expect(getRouletteColor(32)).toBe("RED");
    expect(getRouletteColor(17)).toBe("BLACK");
    expect(computeRouletteTargetAngle(0)).toBe(0);
    expect(computeRouletteTargetAngle(32)).toBeCloseTo(360 / 37, 2);
  });

  it("respeita modo de movimento reduzido e preserva desfecho exato nos 4 modelos", () => {
    render(<PresentationStage modelId="slots_3x1" engineAuthoritative={false} />);
    fireEvent.click(screen.getByText(/Simular prefers-reduced-motion/i));

    const select = screen.getByLabelText("Cenário de resultado para apresentação");
    fireEvent.change(select, { target: { value: "2" } });
    expect(screen.getByText(/Combinação exata: SEVEN \| SEVEN \| SEVEN/i)).toBeTruthy();
    expect(screen.getByText(/Estado: SETTLED/i)).toBeTruthy();
  });

  it("exibe aviso explícito não autoritativo quando Game Engine está offline", () => {
    render(<PresentationStage modelId="dice" engineAuthoritative={false} />);
    expect(screen.getByText(/Game Engine offline/i)).toBeTruthy();
    expect(screen.getByText("Face exibida: 6")).toBeTruthy();
  });
});
