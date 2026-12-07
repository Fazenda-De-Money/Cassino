// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmeraldReplayAndExplanation } from "@/components/presentation-05d/EmeraldReplayAndExplanation";
import { EmeraldCoinStage } from "@/components/presentation-05d/models/EmeraldCoinStage";
import { EmeraldDiceStage } from "@/components/presentation-05d/models/EmeraldDiceStage";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { useConsumerRuntime } from "@/lib/presentation/sdk-bridge/use-consumer-runtime";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function RuntimeHarness() {
  const book = getFixturesForModel("dice")[0]!.book;
  const rt = useConsumerRuntime({ book, reducedMotion: false, soundEnabled: false, soundVolume: 0 });
  return (
    <div>
      <span data-testid="rt-state">{rt.state.visualState}</span>
      <span data-testid="rt-fallback">{String(rt.state.fallbackActive)}:{String(rt.state.fallbackReason)}</span>
      <span data-testid="rt-pause">{String(rt.state.pauseReason)}</span>
      <button type="button" onClick={rt.start}>start</button>
      <button type="button" onClick={rt.simulateAssetFailure}>fail-asset</button>
      <EmeraldReplayAndExplanation
        book={book}
        visualState={rt.state.visualState}
        activeOpSeq={rt.state.activeOpSeq}
        revealed={rt.state.revealed}
        replayCount={rt.state.replayCount}
        onReplay={rt.replay}
      />
    </div>
  );
}

describe("Mission 10D Graphics, Replay & Hygiene Invariants", () => {
  it("mantém a sombra do Dado D6 ancorada fora do SVG rotacionado", () => {
    render(
      <EmeraldDiceStage
        diceFace={6}
        mode="EXACT"
        won
        visualState="PLAYING"
        progress={0.45}
        reducedMotion={false}
        useFallback={false}
        accessibleText="Face 6"
      />,
    );
    const stage = screen.getByTestId("dice-stage");
    const svg = stage.querySelector("svg")!;
    const shadow = screen.getByTestId("dice-ground-shadow");
    expect(svg.contains(shadow)).toBe(false);
    expect(svg.querySelector("ellipse")).toBeNull();
  });

  it("renderiza camadas de espessura metálica 3D e sombra independente no CoinFlip", () => {
    render(
      <EmeraldCoinStage
        face="COROA"
        choice="CARA"
        won={false}
        visualState="PLAYING"
        progress={0.5}
        reducedMotion={false}
        useFallback={false}
        accessibleText="COROA"
      />,
    );
    expect(screen.getAllByTestId("coinflip-rim-edge")).toHaveLength(3);
    expect(screen.getByTestId("coinflip-3d-body").className).toContain("cz-coin-body");
  });

  it("suprime spoiler do resultado anterior durante PLAYING no replay", () => {
    const book = getFixturesForModel("roulette_eu")[0]!.book;
    const { rerender } = render(
      <EmeraldReplayAndExplanation
        book={book}
        visualState="PLAYING"
        activeOpSeq={1}
        revealed={true}
        replayCount={1}
        onReplay={() => {}}
      />,
    );
    expect(screen.getByTestId("presented-outcome-value").textContent).toBe("Em apresentação...");

    rerender(
      <EmeraldReplayAndExplanation
        book={book}
        visualState="COMPLETED"
        activeOpSeq={5}
        revealed={true}
        replayCount={1}
        onReplay={() => {}}
      />,
    );
    expect(screen.getByTestId("presented-outcome-value").textContent).toContain("19:RED");
  });

  it("suspende apresentação em aba inativa e preserva estado autoritativo em asset_load_error", async () => {
    render(<RuntimeHarness />);
    fireEvent.click(screen.getByText("start"));
    await vi.waitFor(() => {
      expect(screen.getByTestId("rt-state").textContent).toBe("PLAYING");
    });
    const hiddenProp = Object.getOwnPropertyDescriptor(document, "hidden");
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByTestId("rt-pause").textContent).toBe("tab_hidden");
    expect(screen.getByTestId("rt-state").textContent).toBe("PAUSED");

    fireEvent.click(screen.getByText("fail-asset"));
    expect(screen.getByTestId("rt-fallback").textContent).toBe("true:asset_load_error");
    if (hiddenProp) Object.defineProperty(document, "hidden", hiddenProp);
    else delete (document as { hidden?: boolean }).hidden;
  });
});
