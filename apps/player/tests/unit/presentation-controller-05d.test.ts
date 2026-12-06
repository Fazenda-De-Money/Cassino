// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultFixture } from "@/lib/presentation/fixtures";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";

describe("usePresentationController (StagePresentationSession @core-zero/consumer-lab@0.2.0)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.__czActivePresentationResources;
  });

  it("percorre os estados via StagePresentationSession, suporta skip/cancel/pause/replay idempotente e zera recursos no unmount", async () => {
    const entry = getDefaultFixture("roulette_eu");
    const { result, unmount } = renderHook(() =>
      usePresentationController({
        book: entry.book,
        reducedMotion: false,
        soundEnabled: false,
        soundVolume: 0.3,
      }),
    );

    expect(result.current.state.visualState).toBe("IDLE");
    expect(window.__czActivePresentationResources).toBe(1);

    await act(async () => {
      result.current.start();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state.visualState).toBe("PLAYING");

    act(() => result.current.pause());
    expect(result.current.state.visualState).toBe("PAUSED");

    act(() => result.current.resume());
    expect(result.current.state.visualState).toBe("PLAYING");

    await act(async () => {
      result.current.skip();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(result.current.state.visualState).toBe("COMPLETED");
    expect(result.current.state.revealed).toBe(true);
    expect(result.current.state.ariaAnnouncement).toContain("19");

    await act(async () => {
      result.current.replay();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.state.visualState).toBe("PLAYING");
    await act(async () => {
      result.current.cancel();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.state.visualState).toBe("CANCELLED");

    await act(async () => {
      result.current.simulateInvalidPayload();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.state.visualState).toBe("ERROR");
    act(() => result.current.reset());
    expect(result.current.state.visualState).toBe("IDLE");

    act(() => result.current.setFallback(true, "webgl_context_lost"));
    expect(result.current.state.fallbackActive).toBe(true);
    expect(result.current.state.fallbackReason).toBe("webgl_context_lost");

    act(() => result.current.previewState("REVEALING"));
    expect(result.current.state.visualState).toBe("REVEALING");

    unmount();
    expect(window.__czActivePresentationResources).toBe(0);
  });

  it("salta direto para COMPLETED em reducedMotion sem alterar o resultado", async () => {
    const entry = getDefaultFixture("coinflip");
    const { result } = renderHook(() =>
      usePresentationController({
        book: entry.book,
        reducedMotion: true,
        soundEnabled: false,
        soundVolume: 0.3,
      }),
    );
    await act(async () => {
      result.current.start();
      await vi.runAllTimersAsync();
    });
    expect(result.current.state.visualState).toBe("COMPLETED");
    expect(result.current.state.revealed).toBe(true);
  });
});
