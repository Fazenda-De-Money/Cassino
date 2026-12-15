// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrashHistoryBar } from "@/components/crash/CrashHistoryBar";
import { CrashWinPopups } from "@/components/crash/CrashWinPopups";
import { generateRoundNpcPool, UNIQUE_NAME_CAPACITY } from "@/components/crash/npc-generator";
import type { AviadorRoundView } from "@/lib/aviador/contracts";

function makeRound(overrides: Partial<AviadorRoundView> = {}): AviadorRoundView {
  return {
    roundId: "avi-test-1",
    state: "SETTLED",
    stakeMinor: 1000,
    payoutMinor: 0,
    curve: "exp_v1",
    growthPerMs: 0.00012,
    minCashoutX100: 101,
    startedAtUnixMs: 1000,
    serverNowUnixMs: 5000,
    elapsedMs: 4000,
    currentX100: 180,
    autoCashoutX100: null,
    resolution: "CRASHED",
    cashoutX100: null,
    resolvedAtMs: 4000,
    crashX100: 180,
    crashAtMs: 4000,
    fairness: {
      modelVersion: "v1.0.0",
      serverSeedHash: "a".repeat(64),
      clientSeed: "cs",
      nonce: 1,
      outcomeIntegrityHash: null,
    },
    ...overrides,
  };
}

afterEach(() => cleanup());

describe("NobreBet Crash — WinPopups e HistoryBar", () => {
  it("exibe derrota discreta quando a rodada encerra em CRASHED", () => {
    render(<CrashWinPopups round={makeRound()} />);
    expect(screen.getByTestId("crash-result-loss").textContent).toContain("1,80×");
  });

  it("exibe os 3 níveis de vitória conforme multiplicador confirmado pelo servidor", () => {
    const { rerender } = render(
      <CrashWinPopups
        round={makeRound({ resolution: "MANUAL_CASHOUT", cashoutX100: 150, payoutMinor: 1500 })}
      />,
    );
    expect(screen.getByTestId("crash-win-normal").textContent).toContain("1,50×");

    const onDismiss = vi.fn();
    rerender(
      <CrashWinPopups
        round={makeRound({ resolution: "MANUAL_CASHOUT", cashoutX100: 350, payoutMinor: 3500 })}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId("crash-win-relevant").textContent).toContain("Ótima Retirada");
    fireEvent.click(screen.getByRole("button"));
    expect(onDismiss).toHaveBeenCalledOnce();

    rerender(
      <CrashWinPopups
        round={makeRound({ resolution: "AUTO_CASHOUT", cashoutX100: 1200, payoutMinor: 12000 })}
      />,
    );
    expect(screen.getByTestId("crash-win-exceptional").textContent).toContain("Grande Retirada");
  });

  it("renderiza histórico de multiplicadores com formatação tabular", () => {
    render(
      <CrashHistoryBar
        history={[
          { roundId: "r1", stakeMinor: 1000, payoutMinor: 0, crashX100: 145, cashoutX100: null },
          { roundId: "r2", stakeMinor: 1000, payoutMinor: 12000, crashX100: 1200, cashoutX100: 500 },
        ]}
      />,
    );
    const bar = screen.getByTestId("crash-history-bar");
    expect(bar.textContent).toContain("1,45×");
    expect(bar.textContent).toContain("12,00×");
  });

  it("gera entre 50 e 120 NPCs únicos por rodada com capacidade > 10.000 nomes e apostas variadas", () => {
    expect(UNIQUE_NAME_CAPACITY).toBeGreaterThanOrEqual(10_000);
    const pool = generateRoundNpcPool(42);
    expect(pool.length).toBeGreaterThanOrEqual(50);
    expect(pool.length).toBeLessThanOrEqual(120);
    const uniqueNames = new Set(pool.map((p) => p.name));
    expect(uniqueNames.size).toBe(pool.length);
    for (const npc of pool) {
      expect(npc.stakeMinor).toBeGreaterThanOrEqual(50);
      expect(npc.stakeMinor).toBeLessThanOrEqual(25_000);
      expect(npc.targetCashoutX100).toBeGreaterThanOrEqual(112);
    }
  });
});
