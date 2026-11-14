import { afterEach, describe, expect, it, vi } from "vitest";
import { probeFivePortTopology } from "@/lib/server/services-health";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.GAME_ENGINE_BASE_URL;
  delete process.env.SIM_REPORT_BASE_URL;
  delete process.env.PAYMENT_SIMULATOR_BASE_URL;
  vi.restoreAllMocks();
});

describe("6-Port Loopback Service Health Topology", () => {
  it("marca serviços opcionais como NOT_CONFIGURED quando não configurados", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ready", postgres: "up", redis: "up" }), { status: 200 })) as unknown as typeof fetch;

    const services = await probeFivePortTopology();
    expect(services).toHaveLength(6);
    expect(services.find((s) => s.id === "player_frontend_http")?.status).toBe("ONLINE");
    expect(services.find((s) => s.id === "game_engine_http")?.status).toBe("NOT_CONFIGURED");
    expect(services.find((s) => s.id === "sim_report_http")?.status).toBe("NOT_CONFIGURED");
    expect(services.find((s) => s.id === "payment_simulator_http")?.status).toBe("NOT_CONFIGURED");
  });

  it("usa /health para Payment Simulator (8082) e detecta ONLINE/OFFLINE corretamente", async () => {
    process.env.GAME_ENGINE_BASE_URL = "http://127.0.0.1:8081";
    process.env.SIM_REPORT_BASE_URL = "http://127.0.0.1:8181";
    process.env.PAYMENT_SIMULATOR_BASE_URL = "http://127.0.0.1:8082";

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes(":8082/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      if (url.includes(":8081/") || url.includes(":8181/")) throw new Error("ECONNREFUSED");
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    }) as unknown as typeof fetch;

    const services = await probeFivePortTopology();
    expect(services.find((s) => s.id === "payment_simulator_http")?.status).toBe("ONLINE");
    expect(services.find((s) => s.id === "game_engine_http")?.status).toBe("OFFLINE");
    expect(services.find((s) => s.id === "sim_report_http")?.status).toBe("OFFLINE");
  });
});
