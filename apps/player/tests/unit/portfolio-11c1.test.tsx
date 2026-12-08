// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMERALD_CATALOG_CARDS } from "@/components/catalog/EmeraldModelCard";
import { CrashVisualDemo } from "@/components/portfolio-10d1/demos/CrashVisualDemo";
import { JackpotVisualDemo } from "@/components/portfolio-10d1/demos/JackpotVisualDemo";
import { MinesVisualDemo } from "@/components/portfolio-10d1/demos/MinesVisualDemo";
import { WheelVisualDemo } from "@/components/portfolio-10d1/demos/WheelVisualDemo";
import { EmeraldReplayAndExplanation } from "@/components/presentation-05d/EmeraldReplayAndExplanation";
import { EXPERIMENTAL_VISUAL_DEMOS } from "@/config/experimental-demos";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import { getDefaultFixture } from "@/lib/presentation/fixtures";
import { hasWebGlRuntimeApi } from "@/lib/renderer/pixi-lifecycle";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO 11C.1 — Portfólio Unificado (4 V1 + 4 Demos Isoladas)", () => {
  it("mantém registro visual isolado separado do CATALOG_V1 com os 6 modelos oficiais", () => {
    expect(Object.keys(CATALOG_V1_MODELS)).toEqual([
      "roulette_eu",
      "slots_3x1",
      "dice",
      "coinflip",
      "plinko",
      "limbo",
    ]);
    expect(EMERALD_CATALOG_CARDS).toHaveLength(6);
    expect(EXPERIMENTAL_VISUAL_DEMOS.map((d) => d.slug)).toEqual([
      "obsidian-bull",
      "guardian-lynx",
      "jade-hare",
      "lunar-rabbit",
      "imperial-tiger",
      "mines",
      "wheel",
      "crash",
      "jackpot",
    ]);
    for (const demo of EXPERIMENTAL_VISUAL_DEMOS) {
      expect(demo.href).toBe(`/demos/${demo.slug}`);
      expect(demo.avifSrcSet).toContain("/art/emerald/portfolio/opt/");
    }
  });

  it("renderiza as 4 demonstrações isoladas client-side apontando para /catalog e abre modal de regras", () => {
    for (const Component of [MinesVisualDemo, WheelVisualDemo, CrashVisualDemo, JackpotVisualDemo]) {
      render(<Component />);
      expect(screen.getByTestId("portfolio-back-link").getAttribute("href")).toBe("/catalog");
      fireEvent.click(screen.getByTestId("portfolio-info-btn"));
      expect(screen.getByTestId("portfolio-info-modal")).toBeTruthy();
      expect(screen.getByText(/créditos fictícios FCRED/i)).toBeTruthy();
      cleanup();
    }
  });

  it("suprime spoiler do resultado durante PLAYING no replay", () => {
    const book = getDefaultFixture("roulette_eu").book;
    render(
      <EmeraldReplayAndExplanation
        book={book}
        visualState="PLAYING"
        activeOpSeq={1}
        revealed={true}
        replayCount={1}
        playerMode
        onReplay={vi.fn()}
      />,
    );

    const outcomeText = screen.getByTestId("presented-outcome-value").textContent ?? "";
    expect(outcomeText).toContain("Em apresentação");
    expect(outcomeText).not.toContain(book.authoritative_summary.value);
  });

  it("hasWebGlRuntimeApi retorna false em jsdom e não lança exceção", () => {
    expect(hasWebGlRuntimeApi()).toBe(false);
  });
});
