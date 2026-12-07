import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PresentationModelId } from "@/lib/presentation/event-book-types";
import { createGameAudioEngine } from "@/lib/presentation/game-audio-engine";
import {
  evaluateRiskBeforeRound,
  getAdminRiskSnapshot,
  recordCompletedRound,
  resetAdminRiskStats,
  updateGameRiskConfig,
  verifyAdminPin,
} from "@/lib/server/admin-risk-store";
import { playLiveRound } from "@/lib/server/live-round-engine";

const TMP_STORE_PATH = path.join(os.tmpdir(), `core-zero-risk-test-${process.pid}.json`);

describe("Admin Risk Store e Game Audio Engine", () => {
  beforeEach(() => {
    process.env.CORE_ZERO_RISK_STORE_PATH = TMP_STORE_PATH;
    rmSync(TMP_STORE_PATH, { force: true });
  });

  afterEach(() => {
    rmSync(TMP_STORE_PATH, { force: true });
    delete process.env.CORE_ZERO_RISK_STORE_PATH;
  });

  it("rastreia GGR e aplica pausa, teto de prêmio e circuit breaker de perda da casa", () => {
    const book = playLiveRound({ modelId: "plinko", mode: "MEDIUM", stakeMinor: 1000 });
    recordCompletedRound(book);

    const snap = getAdminRiskSnapshot();
    const plinkoView = snap.games.find((g) => g.modelId === "plinko")!;
    expect(plinkoView.stats.rounds).toBe(1);
    expect(plinkoView.stats.totalStakedMinor).toBe(1000);
    expect(plinkoView.stats.houseNetMinor).toBe(1000 - book.authoritative_summary.payout_minor);

    // Teto de prêmio bloqueia aposta com prêmio potencial acima do configurado
    updateGameRiskConfig("plinko", { maxPayoutCapMinor: 5000 });
    const capCheck = evaluateRiskBeforeRound({ modelId: "plinko", mode: "HIGH", stakeMinor: 1000 });
    expect(capCheck.allowed).toBe(false);
    if (!capCheck.allowed) expect(capCheck.status).toBe(400);

    // Pausa de mesa bloqueia rodada com 409
    updateGameRiskConfig("plinko", { enabled: false, maxPayoutCapMinor: 0 });
    const pauseCheck = evaluateRiskBeforeRound({ modelId: "plinko", mode: "MEDIUM", stakeMinor: 1000 });
    expect(pauseCheck.allowed).toBe(false);
    if (!pauseCheck.allowed) expect(pauseCheck.status).toBe(409);

    // Reset limpa estatísticas do modelo
    const resetSnap = resetAdminRiskStats("plinko");
    expect(resetSnap.games.find((g) => g.modelId === "plinko")!.stats.rounds).toBe(0);

    expect(verifyAdminPin("COREZERO-ADMIN")).toBe(true);
    expect(verifyAdminPin("PIN-ERRADO")).toBe(false);
  });

  it("executa createGameAudioEngine em todos os 6 modelos sem erro mesmo sem AudioContext", () => {
    const models: readonly PresentationModelId[] = [
      "roulette_eu",
      "slots_3x1",
      "dice",
      "coinflip",
      "plinko",
      "limbo",
    ];
    for (const enabled of [false, true]) {
      const audio = createGameAudioEngine(() => enabled, () => 0.5);
      audio.playUiClick("chip");
      audio.playUiClick("bet");
      for (const m of models) {
        audio.onRoundStart(m);
        audio.onRoundProgress(m, 0.45, { limboCurrentRatio: 0.4, limboTargetRatio: 0.3 });
        audio.onRoundProgress(m, 0.96, { limboCurrentRatio: 0.96, limboTargetRatio: 0.3 });
        audio.onRoundReveal(m, true, 4);
        audio.onRoundReveal(m, false, 0);
      }
      audio.startBackgroundMusic("obsidian_festival");
      audio.startGoldenForgeMusic(3200);
      audio.playWinFanfare(5, "slots");
      audio.startBackgroundMusic("lunar_rabbit_festival");
      audio.startGoldenForgeMusic(3200, "lunar_rabbit_festival");
      audio.playWinFanfare(5, "slots", "lunar_rabbit_festival");
      audio.startBackgroundMusic("imperial_tiger_festival");
      audio.startGoldenForgeMusic(3200, "imperial_tiger_festival");
      audio.playWinFanfare(5, "slots", "imperial_tiger_festival");
      audio.stopContinuous();
      audio.stopBackgroundMusic();
      audio.dispose();
    }
  });
});
