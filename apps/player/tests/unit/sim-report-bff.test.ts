import { afterEach, describe, expect, it, vi } from "vitest";
import {
  exportSimulationReport,
  fetchSanitizedPlayerRoundView,
  getModelDistribution,
  getSimulationReport,
  listSimulations,
  verifyRoundIndependently,
} from "@/lib/server/sim-report-client";
import { DOCUMENTED_ROUND_FIXTURES } from "@/lib/server/t02-09b-fixtures";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.SIM_REPORT_BASE_URL;
  delete process.env.GAME_ENGINE_BASE_URL;
  vi.restoreAllMocks();
});

describe("BFF Sim Report & Verification Client (T2 09B)", () => {
  it("retorna experimentos e relatórios marcados como DOCUMENTED_FIXTURE quando :8181 está offline", async () => {
    const listed = await listSimulations();
    expect(listed.dataOrigin).toBe("DOCUMENTED_FIXTURE");
    expect(listed.experiments.map((e) => e.experiment_id)).toContain("fixture-09b");

    const report = await getSimulationReport("fixture-09b-1m");
    expect(report.dataOrigin).toBe("DOCUMENTED_FIXTURE");
    expect(report.report?.results).toHaveLength(4);
    expect(report.report?.results[0]?.sample_size).toBe(1_000_000);
  });

  it("exporta CSV/JSON/JSONL com marcação explícita de DOCUMENTED_FIXTURE offline", async () => {
    const csv = await exportSimulationReport("fixture-09b", "csv");
    expect(csv.ok).toBe(true);
    if (csv.ok) {
      expect(csv.dataOrigin).toBe("DOCUMENTED_FIXTURE");
      expect(csv.body).toContain("experiment_id,data_origin,model_id");
      expect(csv.body).toContain("DOCUMENTED_FIXTURE,slots_3x1");
    }
  });

  it("retorna 503 honesto em verifyRoundIndependently quando :8181 está offline", async () => {
    const res = await verifyRoundIndependently({
      server_seed_hex: "aa".repeat(32),
      expected_server_seed_hash: "bb".repeat(32),
      client_seed: "seed-1",
      nonce: 1,
      model_id: "coinflip",
      model_version: "v1.0.0",
      expected_spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      stake: 100,
      expected_outcome: "CARA",
      expected_payout: 196,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(503);
      expect(res.code).toBe("SIM_REPORT_UNAVAILABLE");
    }
  });

  it("valida /v1/verify quando :8181 responde ao vivo e retorna distribuição teórica", async () => {
    process.env.SIM_REPORT_BASE_URL = "http://127.0.0.1:8181";
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/v1/verify")) {
        return new Response(
          JSON.stringify({
            valid: true,
            seed_commitment_match: true,
            model_digest_match: true,
            draws_match: true,
            outcome_match: true,
            payout_match: true,
          }),
          { status: 200 },
        );
      }
      return new Response("not-found", { status: 404 });
    }) as unknown as typeof fetch;

    const verifyRes = await verifyRoundIndependently({
      server_seed_hex: "aa".repeat(32),
      expected_server_seed_hash: "bb".repeat(32),
      client_seed: "seed-1",
      nonce: 1,
      model_id: "coinflip",
      model_version: "v1.0.0",
      expected_spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      stake: 100,
      expected_outcome: "CARA",
      expected_payout: 196,
    });
    expect(verifyRes.ok).toBe(true);
    if (verifyRes.ok) {
      expect(verifyRes.report.valid).toBe(true);
    }

    const dist = await getModelDistribution("coinflip");
    expect(dist.distribution?.paytable_cdf?.length).toBeGreaterThan(0);
  });

  it("aplica STRIP_SECRETS em fetchSanitizedPlayerRoundView de :8081 e resolve X-Core-Zero-Data-Source 07B", async () => {
    process.env.GAME_ENGINE_BASE_URL = "http://127.0.0.1:8081";
    process.env.SIM_REPORT_BASE_URL = "http://127.0.0.1:8181";
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/v1/simulations")) {
        return new Response(
          JSON.stringify({
            experiments: [{ experiment_id: "exp-live-1", total_samples_processed: 1000 }],
          }),
          { status: 200, headers: { "X-Core-Zero-Data-Source": "LIVE_READ_ONLY" } },
        );
      }
      return new Response(
        JSON.stringify({
          ...DOCUMENTED_ROUND_FIXTURES["fixture-round-001"],
          server_seed_hex: "secret-should-be-stripped",
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const liveList = await listSimulations();
    expect(liveList.studioDataSource).toBe("LIVE_READ_ONLY");

    const res = await fetchSanitizedPlayerRoundView("fixture-round-001");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect("server_seed_hex" in res.round).toBe(false);
      expect(res.round.server_seed_hash).toHaveLength(64);
    }
  });
});
