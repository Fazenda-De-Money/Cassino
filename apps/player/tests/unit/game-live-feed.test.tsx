// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GameLiveFeedOverlay,
  GamePlayersBadge,
  resolveGameSocialProfile,
} from "@/components/game-social/GameLiveFeedOverlay";

describe("GameLiveFeedOverlay", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("usa perfil Bolinha e multiplicadores altos (10x/100x/1000x) no Plinko", () => {
    const profile = resolveGameSocialProfile("plinko");
    expect(profile.unitLabel).toBe("Bolinha");
    const mults = profile.weightedMultipliers.map(([m]) => m);
    expect(mults).toContain(10);
    expect(mults).toContain(100);
    expect(mults).toContain(1000);
  });

  it("exibe contagem quebrada de jogadores no badge", () => {
    render(<GamePlayersBadge gameKey="plinko" />);
    const badge = screen.getByTestId("game-players-badge");
    const n = Number(badge.textContent?.match(/\d+/)?.[0] ?? "0");
    expect(n).toBeGreaterThanOrEqual(83);
    expect(n).toBeLessThanOrEqual(197);
    expect(n % 5).not.toBe(0);
  });

  it("exibe o toast de ganho no Plinko e some automaticamente apos 3 segundos", () => {
    vi.useFakeTimers();
    render(<GameLiveFeedOverlay gameKey="plinko" />);
    expect(screen.queryByTestId("game-live-win-toast")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    const toast = screen.getByTestId("game-live-win-toast");
    expect(toast.textContent).toContain("Bolinha");
    expect(toast.textContent).toContain("FCRED");

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.queryByTestId("game-live-win-toast")).toBeNull();
  });
});
