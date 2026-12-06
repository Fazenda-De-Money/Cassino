import { afterEach, describe, expect, it, vi } from "vitest";
import { getCatalogModelById, getExperimentalCatalog } from "@/lib/server/game-engine-client";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.GAME_ENGINE_BASE_URL;
  vi.restoreAllMocks();
});

describe("Game Engine Catalog Adapter", () => {
  it("retorna NOT_CONFIGURED com fixtures documentadas quando GAME_ENGINE_BASE_URL não está definida", async () => {
    const res = await getExperimentalCatalog();
    expect(res.engineStatus).toBe("NOT_CONFIGURED");
    expect(res.models.map((m) => m.model.id)).toEqual([
      "dice",
      "coinflip",
      "roulette_eu",
      "slots_3x1",
      "plinko",
      "limbo",
    ]);
    expect(res.models.every((m) => m.authoritative === false && m.dataOrigin === "DOCUMENTED_FIXTURE")).toBe(true);
  });

  it("retorna UNAVAILABLE quando o Game Engine está offline em loopback", async () => {
    process.env.GAME_ENGINE_BASE_URL = "http://127.0.0.1:8081";
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED")) as unknown as typeof fetch;

    const res = await getExperimentalCatalog();
    expect(res.engineStatus).toBe("UNAVAILABLE");
    expect(res.models[0].availability).toBe("UNAVAILABLE");
  });

  it("rejeita payload corrompido com INVALID_RESPONSE em vez de propagar dados inválidos", async () => {
    process.env.GAME_ENGINE_BASE_URL = "http://127.0.0.1:8081";
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ currency: "FCRED", models: [{ id: "" }] }), { status: 200 }),
    ) as unknown as typeof fetch;

    const res = await getExperimentalCatalog();
    expect(res.engineStatus).toBe("INVALID_RESPONSE");
    expect(res.models.every((m) => m.authoritative === false)).toBe(true);
  });

  it("retorna LIVE_GAME_ENGINE autoritativo quando /v1/models responde contrato válido", async () => {
    process.env.GAME_ENGINE_BASE_URL = "http://127.0.0.1:8081";
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          currency: "FCRED",
          models: [
            {
              id: "dice",
              version: "v1.0.0",
              name: "Dado Autorizado",
              description: "Motor ao vivo",
              outcome_space_size: 6,
              distribution_summary: "Uniforme 1..6",
              default_mode: "EXACT",
              spec_digest: "abc123",
              paytable: [
                {
                  rule_id: "EXACT",
                  description: "Exato",
                  probability_num: 1,
                  probability_den: 6,
                  multiplier_num: 576,
                  multiplier_den: 100,
                },
              ],
              modes: [
                {
                  mode: "EXACT",
                  theoretical_rtp: 0.96,
                  house_edge: 0.04,
                  variance: 4.608,
                  std_dev: 2.1466,
                  hit_frequency: 1 / 6,
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const single = await getCatalogModelById("dice");
    expect(single.catalog.engineStatus).toBe("LIVE_GAME_ENGINE");
    expect(single.entry?.authoritative).toBe(true);
    expect(single.entry?.dataOrigin).toBe("LIVE_GAME_ENGINE");
    expect(single.entry?.model.name).toBe("Dado Autorizado");
  });
});
