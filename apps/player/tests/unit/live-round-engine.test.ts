import { describe, expect, it } from "vitest";
import { validateEventBookV1 } from "@/lib/presentation/validate-event-book";
import { LiveRoundValidationError, playLiveRound, type LiveRoundRequest } from "@/lib/server/live-round-engine";

describe("Live Round Engine (POST /api/play/round)", () => {
  const validCases: ReadonlyArray<LiveRoundRequest> = [
    { modelId: "roulette_eu", mode: "RED", stakeMinor: 500 },
    { modelId: "roulette_eu", mode: "STRAIGHT", stakeMinor: 200, target: 17 },
    { modelId: "slots_3x1", mode: "STANDARD", stakeMinor: 1000 },
    { modelId: "dice", mode: "EXACT", stakeMinor: 500, target: 4 },
    { modelId: "dice", mode: "HIGH", stakeMinor: 500 },
    { modelId: "coinflip", mode: "STANDARD", stakeMinor: 2500, choice: "COROA" },
    { modelId: "plinko", mode: "HIGH", stakeMinor: 1000 },
    { modelId: "limbo", mode: "TARGET_10X", stakeMinor: 1500 },
  ];

  it("gera EventBook v1 válido e consistente para todos os 6 modelos e modos", () => {
    for (const req of validCases) {
      const book = playLiveRound(req);
      const validation = validateEventBookV1(book);
      expect(validation.valid, `${req.modelId}/${req.mode}: ${validation.errors.join("; ")}`).toBe(true);
      expect(book.real_money_enabled).toBe(false);
      expect(book.currency).toBe("FCRED");
      expect(book.authoritative_summary.stake_minor).toBe(req.stakeMinor);
    }
  });

  it("gera round_id únicos e variação real entre chamadas consecutivas", () => {
    const ids = new Set<string>();
    const values = new Set<string>();
    for (let i = 0; i < 16; i += 1) {
      const book = playLiveRound({ modelId: "limbo", mode: "TARGET_2X", stakeMinor: 500 });
      ids.add(book.authoritative_summary.round_id);
      values.add(book.authoritative_summary.value);
    }
    expect(ids.size).toBe(16);
    expect(values.size).toBeGreaterThan(1);
  });

  it("rejeita aposta fora dos limites ou alvo ausente em modo restrito", () => {
    expect(() =>
      playLiveRound({ modelId: "plinko", mode: "MEDIUM", stakeMinor: 50 }),
    ).toThrow(LiveRoundValidationError);

    expect(() =>
      playLiveRound({ modelId: "dice", mode: "EXACT", stakeMinor: 500, target: 9 }),
    ).toThrow(LiveRoundValidationError);
  });
});
