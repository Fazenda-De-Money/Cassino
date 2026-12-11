import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET as getCatalog } from "@/app/api/catalog/route";
import { GET as getCatalogModel } from "@/app/api/catalog/[model]/route";
import { GET as getFixtures } from "@/app/api/fixtures/route";
import { GET as getServicesHealth } from "@/app/api/services/health/route";
import { POST as postVerify } from "@/app/api/verify/route";
import { resetIdentitySession } from "@/lib/auth/session-query";

describe("Minimização de diagnósticos públicos em /api/services/health e /api/catalog", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS;
  });

  it("omite endpoints internos, latências e URLs loopback sem sessão em produção", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS;

    const healthRes = await getServicesHealth(new NextRequest("http://127.0.0.1:3002/api/services/health"));
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("cache-control")).toBe("no-store");
    const healthJson = (await healthRes.json()) as {
      diagnosticsRedacted: boolean;
      services: Array<{ endpoint: string; latencyMs: number | null }>;
    };
    expect(healthJson.diagnosticsRedacted).toBe(true);
    expect(healthJson.services.every((s) => s.endpoint === "internal" && s.latencyMs === null)).toBe(true);
    expect(JSON.stringify(healthJson)).not.toMatch(/127\.0\.0\.1|8080|8081|8181|3000|3002/);

    const catRes = await getCatalog(new NextRequest("http://127.0.0.1:3002/api/catalog"));
    expect(catRes.status).toBe(200);
    const catJson = (await catRes.json()) as { engineEndpoint: string };
    expect(catJson.engineEndpoint).toBe("internal");

    const modelRes = await getCatalogModel(new NextRequest("http://127.0.0.1:3002/api/catalog/dice"), {
      params: Promise.resolve({ model: "dice" }),
    });
    expect(modelRes.status).toBe(200);
    const modelJson = (await modelRes.json()) as { engineEndpoint: string };
    expect(modelJson.engineEndpoint).toBe("internal");

    const fixRes = await getFixtures(new NextRequest("http://127.0.0.1:3002/api/fixtures"));
    expect(fixRes.status).toBe(200);
    expect(fixRes.headers.get("cache-control")).toBe("no-store");
    const fixJson = (await fixRes.json()) as { endpoint: string };
    expect(fixJson.endpoint).toBe("internal");

    delete process.env.SIM_REPORT_BASE_URL;
    const verRes = await postVerify(
      new NextRequest("http://127.0.0.1:3002/api/verify", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3002",
          origin: "http://127.0.0.1:3002",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          server_seed_hex: "0".repeat(64),
          expected_server_seed_hash: "a".repeat(64),
          client_seed: "test-seed",
          nonce: 1,
          model_id: "coinflip",
          model_version: "v1.0.0",
          expected_spec_digest: "b".repeat(64),
          stake: 100,
          expected_outcome: "CARA",
          expected_payout: 196,
        }),
      }),
    );
    expect(verRes.status).toBe(503);
    expect(verRes.headers.get("cache-control")).toBe("no-store");
    expect(await verRes.text()).not.toMatch(/127\.0\.0\.1|8181/);
  });

  it("limpa cache wallet, pam e history ao trocar de identidade", async () => {
    const removed: unknown[] = [];
    const invalidated: unknown[] = [];
    const fakeClient = {
      removeQueries: (arg: unknown) => removed.push(arg),
      invalidateQueries: async (arg: unknown) => {
        invalidated.push(arg);
      },
    } as unknown as Parameters<typeof resetIdentitySession>[0];

    await resetIdentitySession(fakeClient);
    expect(removed).toEqual([
      { queryKey: ["wallet"] },
      { queryKey: ["pam"] },
      { queryKey: ["history"] },
    ]);
    expect(invalidated.length).toBeGreaterThanOrEqual(3);
  });

  it("mantém telemetria loopback quando PLAYER_ALLOW_PUBLIC_DIAGNOSTICS=true em laboratório controlado", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS = "true";

    const healthRes = await getServicesHealth(new NextRequest("http://127.0.0.1:3002/api/services/health"));
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { diagnosticsRedacted: boolean };
    expect(healthJson.diagnosticsRedacted).toBe(false);
  });
});
