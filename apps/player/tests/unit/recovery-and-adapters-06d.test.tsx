// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmeraldParameterPanel } from "@/components/presentation-05d/EmeraldParameterPanel";
import { EmeraldStateLab } from "@/components/presentation-05d/EmeraldStateLab";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import { validateEducationalParams } from "@/lib/presentation/catalog-v1";
import { getDefaultFixture, getFixturesForModel } from "@/lib/presentation/fixtures";
import { buildEducationalBannerViewModel } from "@/lib/presentation/sdk-bridge";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Adaptadores, recuperacao de ciclo de vida e painel interativo (06D)", () => {
  it("gera StageSnapshots imutaveis (deepFreeze) e libera 100% dos recursos em dispose/unmount", () => {
    const models = ["roulette_eu", "slots_3x1", "dice", "coinflip"] as const;
    for (const modelId of models) {
      const snaps: unknown[] = [];
      const pair = createStageAdapterPair(modelId, (snap) => snaps.push(snap));
      const book = getDefaultFixture(modelId).book;

      pair.primary.mount({
        sceneProfile: book.presentation.scene_profile,
        reducedMotion: false,
        minTouchTargetPx: 44,
        assetBundleId: `emerald-${modelId}`,
      });
      pair.primary.onStagePrepare(book.ops[0], book);
      pair.primary.onMotionStart(
        {
          op: book.ops[1],
          effectiveDurationMs: 1200,
          reducedMotionApplied: false,
        },
        book,
      );
      pair.primary.onRevealResult(book.ops[2], book);
      pair.primary.onHighlightOutcome(book.ops[3], book);
      pair.primary.onPayoutBanner(buildEducationalBannerViewModel(book.ops[4], book.authoritative_summary), book);
      pair.primary.onRoundComplete(book.ops[5], book.authoritative_summary, book);

      expect(snaps.length).toBeGreaterThanOrEqual(6);
      const last = snaps.at(-1) as { authoritativeSummary: unknown };
      expect(Object.isFrozen(last)).toBe(true);
      expect(Object.isFrozen(last.authoritativeSummary)).toBe(true);

      pair.primary.dispose();
      pair.fallback.dispose();
      expect(pair.primary.getResourceUsage()).toMatchObject({
        activeNodes: 0,
        activeTextures: 0,
        activeTickers: 0,
        disposed: true,
      });
    }
  });

  it("recupera de perda WebGL, falha de asset, troca de aba, resize e unmount sem alterar resultado", async () => {
    vi.useFakeTimers();
    const book = getDefaultFixture("roulette_eu").book;
    const pair = createStageAdapterPair("roulette_eu");

    const { result, unmount } = renderHook(() =>
      usePresentationController({
        book,
        reducedMotion: false,
        soundEnabled: false,
        soundVolume: 0,
        adapter: pair.primary,
        fallbackAdapter: pair.fallback,
      }),
    );

    await act(async () => {
      result.current.start();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state.visualState).toBe("PLAYING");

    // 1. Troca de aba / janela minimizada: NÃO pausa a rodada, mantém execução contínua
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.state.visualState).toBe("PLAYING");
    expect(result.current.state.pauseReason).toBeNull();

    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.state.visualState).toBe("PLAYING");
    expect(result.current.state.pauseReason).toBeNull();

    // 2. Resize / rotacao incrementa viewportEpoch sem perder estado
    const epochBefore = result.current.state.viewportEpoch;
    act(() => {
      window.dispatchEvent(new Event("orientationchange"));
    });
    expect(result.current.state.viewportEpoch).toBeGreaterThan(epochBefore);

    // 3. Perda WebGL durante PLAYING -> ativa fallback mantendo resultado identico
    if ("simulateContextLoss" in pair.primary) {
      (pair.primary as { simulateContextLoss(): void }).simulateContextLoss();
    }
    act(() => {
      result.current.setFallback(true, "webgl_context_lost");
    });
    expect(result.current.state.fallbackActive).toBe(true);
    expect(result.current.state.fallbackReason).toBe("webgl_context_lost");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(result.current.state.visualState).toBe("COMPLETED");

    // 4. Falha simulada de carregamento de assets -> ativa fallback asset_load_error
    act(() => {
      result.current.simulateAssetFailure();
    });
    expect(result.current.state.fallbackActive).toBe(true);
    expect(result.current.state.fallbackReason).toBe("asset_load_error");

    unmount();
    expect(window.__czActivePresentationResources).toBe(0);
  });

  it("habilita Replay da mesma fixture em COMPLETED e suporta falha de assets no StateLab", () => {
    const onReplay = vi.fn();
    const onSimulateAssetFailure = vi.fn();
    const fixtures = getFixturesForModel("coinflip");
    const validation = validateEducationalParams("coinflip", {
      mode: "FLIP",
      stakeMinor: 1000,
      choice: "CARA",
    });

    const { rerender } = render(
      <EmeraldParameterPanel
        modelId="coinflip"
        fixtures={fixtures}
        selectedFixtureId={fixtures[0]!.id}
        paramInput={{ mode: "FLIP", stakeMinor: 1000, choice: "CARA" }}
        stakeRawInput="1000"
        paramValidation={validation}
        visualState="PLAYING"
        onSelectModel={vi.fn()}
        onSelectFixture={vi.fn()}
        onChangeMode={vi.fn()}
        onChangeStakeRaw={vi.fn()}
        onChangeTargetRaw={vi.fn()}
        onChangeChoice={vi.fn()}
        onStart={vi.fn()}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
        onRestoreDefaults={vi.fn()}
        onReplay={onReplay}
      />,
    );

    expect((screen.getByTestId("panel-replay-btn") as HTMLButtonElement).disabled).toBe(true);

    rerender(
      <EmeraldParameterPanel
        modelId="coinflip"
        fixtures={fixtures}
        selectedFixtureId={fixtures[0]!.id}
        paramInput={{ mode: "FLIP", stakeMinor: 1000, choice: "CARA" }}
        stakeRawInput="1000"
        paramValidation={validation}
        visualState="COMPLETED"
        onSelectModel={vi.fn()}
        onSelectFixture={vi.fn()}
        onChangeMode={vi.fn()}
        onChangeStakeRaw={vi.fn()}
        onChangeTargetRaw={vi.fn()}
        onChangeChoice={vi.fn()}
        onStart={vi.fn()}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
        onRestoreDefaults={vi.fn()}
        onReplay={onReplay}
      />,
    );

    const replayBtn = screen.getByTestId("panel-replay-btn") as HTMLButtonElement;
    expect(replayBtn.disabled).toBe(false);
    fireEvent.click(replayBtn);
    expect(onReplay).toHaveBeenCalledTimes(1);

    render(
      <EmeraldStateLab
        visualState="IDLE"
        fallbackActive={false}
        onPreviewState={vi.fn()}
        onSimulateContextLoss={vi.fn()}
        onSimulateInvalidPayload={vi.fn()}
        onSimulateAssetFailure={onSimulateAssetFailure}
      />,
    );
    fireEvent.click(screen.getByTestId("toggle-state-lab-btn"));
    fireEvent.click(screen.getByTestId("simulate-asset-failure-btn"));
    expect(onSimulateAssetFailure).toHaveBeenCalledTimes(1);
  });
});
