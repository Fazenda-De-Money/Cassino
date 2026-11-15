import { afterEach, describe, expect, it, vi } from "vitest";
import { probeLocalServicesHealth } from "@/lib/financial-core/bff-service";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.PLAYER_FRONTEND_BASE_URL;
  delete process.env.GAME_ENGINE_BASE_URL;
  delete process.env.PAYMENT_SIMULATOR_BASE_URL;
  delete process.env.FINANCIAL_CORE_BASE_URL;
  vi.restoreAllMocks();
});

describe("Back-office 5-port Local Services Health probe", () => {
  it("retorna NOT_CONFIGURED para Player Frontend, Game Engine e Payment Simulator sem env", async () => {
    process.env.IGC_DB_PATH = `/tmp/igc-svc-health-${Date.now()}.db`;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch;

    const probes = await probeLocalServicesHealth();
    expect(probes).toHaveLength(5);
    expect(probes.find((p) => p.id === "pam_sqlite")?.status).toBe("ONLINE");
    expect(probes.find((p) => p.id === "player_frontend_http")?.status).toBe("NOT_CONFIGURED");
    expect(probes.find((p) => p.id === "game_engine_http")?.status).toBe("NOT_CONFIGURED");
    expect(probes.find((p) => p.id === "payment_simulator_http")?.status).toBe("NOT_CONFIGURED");
  });

  it("identifica Player Frontend (:3002 /api/health) e Payment Simulator (:8082 /health) online", async () => {
    process.env.IGC_DB_PATH = `/tmp/igc-svc-health-${Date.now()}-2.db`;
    process.env.PLAYER_FRONTEND_BASE_URL = "http://127.0.0.1:3002";
    process.env.PAYMENT_SIMULATOR_BASE_URL = "http://127.0.0.1:8082";

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith(":3002/api/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      if (url.endsWith(":8082/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      return new Response(JSON.stringify({ status: "ready", postgres: "up", redis: "up" }), { status: 200 });
    }) as unknown as typeof fetch;

    const probes = await probeLocalServicesHealth();
    expect(probes.find((p) => p.id === "player_frontend_http")?.status).toBe("ONLINE");
    expect(probes.find((p) => p.id === "payment_simulator_http")?.status).toBe("ONLINE");
  });
});
