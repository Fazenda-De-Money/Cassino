// @vitest-environment jsdom
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WinCelebrationOverlay } from "@/components/vfx/WinCelebrationOverlay";
import { getAdminRiskSnapshot } from "@/lib/server/admin-risk-store";
import {
  cashoutMinesRound,
  computeMinesMultiplierX100,
  pickMinesTile,
  settleCrashRound,
  spinJackpotRound,
  spinWheelRound,
  startCrashRound,
  startMinesRound,
} from "@/lib/server/arcade-round-engine";

const TMP_STORE_PATH = path.join(os.tmpdir(), `core-zero-arcade-test-${process.pid}.json`);

describe("Arcade Round Engine + WinCelebrationOverlay (10 jogos)", () => {
  beforeEach(() => {
    process.env.CORE_ZERO_RISK_STORE_PATH = TMP_STORE_PATH;
    rmSync(TMP_STORE_PATH, { force: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    rmSync(TMP_STORE_PATH, { force: true });
    delete process.env.CORE_ZERO_RISK_STORE_PATH;
  });

  it("registra todos os 10 jogos (6 V1 + 4 arcade) no painel /admin e executa jogadas CSPRNG válidas", () => {
    const initialSnap = getAdminRiskSnapshot();
    expect(initialSnap.games.map((g) => g.modelId)).toEqual([
      "roulette_eu",
      "slots_3x1",
      "dice",
      "coinflip",
      "plinko",
      "limbo",
      "mines",
      "crash",
      "wheel",
      "jackpot",
      "obsidian_bull",
      "lunar_rabbit",
      "imperial_tiger",
    ]);

    // Mines: start não expõe mineIndices e calcula multiplicador crescente
    const minesStart = startMinesRound({ stakeMinor: 1000, mineCount: 3 });
    expect("mineIndices" in minesStart).toBe(false);
    expect(computeMinesMultiplierX100(3, 1)).toBeGreaterThan(100);

    // Tenta abrir casas até sacar ou explodir
    let settled = false;
    for (let idx = 0; idx < 25 && !settled; idx += 1) {
      const pick = pickMinesTile({ gameId: minesStart.gameId, tileIndex: idx });
      if (pick.status === "safe") {
        const out = cashoutMinesRound({ gameId: minesStart.gameId });
        expect(out.status).toBe("cashed_out");
        expect(out.payoutMinor).toBeGreaterThan(1000);
        expect(out.mineIndices).toHaveLength(3);
        settled = true;
      } else {
        expect(pick.payoutMinor).toBe(0);
        settled = true;
      }
    }
    expect(settled).toBe(true);

    // Crash: start e settle (crash sem saque e saque quando crashPointX100 > 101)
    const crashRun = startCrashRound({ stakeMinor: 500 });
    expect(crashRun.crashPointX100).toBeGreaterThanOrEqual(100);
    const crashSettled = settleCrashRound({
      gameId: crashRun.gameId,
      cashedOutAtX100: crashRun.crashPointX100 >= 105 ? 105 : null,
    });
    expect(crashSettled.won).toBe(crashRun.crashPointX100 >= 105);

    // Wheel e Jackpot
    const wheelRes = spinWheelRound({ stakeMinor: 500, risk: "GOLD" });
    expect(wheelRes.segmentIndex).toBeGreaterThanOrEqual(0);
    expect(wheelRes.segmentIndex).toBeLessThan(12);

    const jackpotRes = spinJackpotRound({ stakeMinor: 500, chosenGroupId: "esmeralda" });
    expect(["esmeralda", "ouro", "jade", "ambar", "onix"]).toContain(jackpotRes.winningGroupId);

    const afterSnap = getAdminRiskSnapshot();
    expect(afterSnap.totals.rounds).toBeGreaterThanOrEqual(4);
  });

  it("renderiza WinCelebrationOverlay com valor formatado quando ganha", () => {
    vi.useFakeTimers();
    render(
      <WinCelebrationOverlay
        triggerKey="win-1"
        payoutMinor={4500}
        multiplierRatio={4.5}
        reducedMotion={true}
      />,
    );
    act(() => {
      vi.advanceTimersByTime(10);
    });
    const overlay = screen.getByTestId("win-celebration-overlay");
    expect(overlay).toBeTruthy();
    expect(overlay.textContent).toContain("45,00 FCRED");
    expect(overlay.textContent).toContain("4,50×");
  });
});
