import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { validateLoopbackBaseUrl } from "@/lib/financial-core/config";
import {
  FinancialCoreAdapterError,
  checkHealthz,
  checkReadyz,
  getReservationById,
  getTransactionById,
  getWalletByOwner,
  getWalletEntries,
  listReconciliations,
  sanitizeActorHeader,
} from "@/lib/financial-core/client";
import { startMockFinancialCoreServer, type MockFinancialCoreServer } from "../helpers/mock-financial-core";

const WALLET_ID = "11111111-1111-4111-8111-111111111111";
const TX_ID = "33333333-3333-4333-8333-333333333333";
const RES_ID = "55555555-5555-4555-8555-555555555555";
const PLAYER_ID = "usr-player-1";

describe("Financial Core contracts & server adapter (MOCK_FINANCIAL_CORE_OPENAPI_SERVER)", () => {
  let mock: MockFinancialCoreServer;
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    mock = await startMockFinancialCoreServer(PLAYER_ID);
  });

  afterEach(() => {
    mock.setMode("healthy");
    mock.requests.length = 0;
    process.env = { ...savedEnv };
  });

  afterAll(async () => {
    process.env = savedEnv;
    await mock.close();
  });

  function configureMockEnv(overrides: Record<string, string | undefined> = {}) {
    process.env.FINANCIAL_CORE_BASE_URL = mock.baseUrl;
    process.env.FINANCIAL_CORE_CLIENT_API_KEY = mock.clientKey;
    process.env.FINANCIAL_CORE_ADMIN_API_KEY = mock.adminKey;
    process.env.FINANCIAL_CORE_TIMEOUT_MS = "400";
    process.env.FINANCIAL_CORE_MAX_RETRIES = "1";
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  it("validates happy-path OpenAPI/Go contracts and propagates sanitized X-Actor-ID", async () => {
    configureMockEnv();
    const h = await checkHealthz();
    const r = await checkReadyz();
    expect(h.data.status).toBe("ok");
    expect(r.data).toEqual({ status: "ready", postgres: "up", redis: "up" });

    const wallet = await getWalletByOwner(PLAYER_ID, "adm-1\r\nEvil", "client");
    expect(wallet.currency).toBe("FCRED");
    expect(wallet.available_balance).toBe(18500);

    const entries = await getWalletEntries(WALLET_ID, { limit: 10 }, "adm-1", "client");
    expect(entries.items).toHaveLength(1);
    expect(entries.items[0].direction).toBe("CREDIT");

    const tx = await getTransactionById(TX_ID, "adm-1");
    expect(tx.id).toBe(TX_ID);

    const resv = await getReservationById(RES_ID, "adm-1");
    expect(resv.status).toBe("RESERVED");

    const recs = await listReconciliations(10, "adm-1");
    expect(recs[0].discrepancy_count).toBe(0);

    expect(sanitizeActorHeader("adm-1\r\nEvil")).toBe("adm-1Evil");
    expect(mock.requests.some((req) => req.apiKeyRole === "admin" && req.path === "/v1/reconciliations?limit=10")).toBe(true);
  });

  it("handles redis degraded without hiding live readiness", async () => {
    configureMockEnv();
    mock.setMode("redis_degraded");
    const ready = await checkReadyz();
    expect(ready.data.postgres).toBe("up");
    expect(ready.data.redis).toBe("degraded");
  });

  it("maps 503 unavailable cleanly without fabricating zeros", async () => {
    configureMockEnv({ FINANCIAL_CORE_MAX_RETRIES: "0" });
    mock.setMode("unavailable_503");
    await expect(getWalletByOwner(PLAYER_ID, "usr-player-1")).rejects.toMatchObject({
      name: "FinancialCoreAdapterError",
      code: "UNAVAILABLE",
      httpStatus: 503,
    });
  });

  it("retries flaky GET once and recovers cleanly", async () => {
    configureMockEnv({ FINANCIAL_CORE_MAX_RETRIES: "1" });
    mock.setMode("flaky_once_503");
    const wallet = await getWalletByOwner(PLAYER_ID, "usr-player-1");
    expect(wallet.owner_id).toBe(PLAYER_ID);
    expect(mock.requests.filter((r) => r.path.includes("/wallet"))).toHaveLength(2);
  });

  it("aborts slow upstream with TIMEOUT error", async () => {
    configureMockEnv({ FINANCIAL_CORE_TIMEOUT_MS: "250", FINANCIAL_CORE_MAX_RETRIES: "0" });
    mock.setMode("timeout");
    await expect(getWalletByOwner(PLAYER_ID, "usr-player-1")).rejects.toMatchObject({
      code: "TIMEOUT",
      httpStatus: 504,
    });
  });

  it("rejects malformed JSON and schema drift with CONTRACT_MISMATCH", async () => {
    configureMockEnv();
    mock.setMode("invalid_json");
    await expect(getWalletByOwner(PLAYER_ID)).rejects.toMatchObject({
      code: "CONTRACT_MISMATCH",
    });

    mock.setMode("inconsistent_schema");
    await expect(getWalletByOwner(PLAYER_ID)).rejects.toMatchObject({
      code: "CONTRACT_MISMATCH",
    });
  });

  it("blocks non-loopback URLs (anti-SSRF) and missing credentials", async () => {
    expect(validateLoopbackBaseUrl("http://127.0.0.1:8080/").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://169.254.169.254/latest").ok).toBe(false);
    expect(validateLoopbackBaseUrl("https://evil.example.com").ok).toBe(false);

    configureMockEnv({ FINANCIAL_CORE_BASE_URL: "https://evil.example.com" });
    await expect(getWalletByOwner(PLAYER_ID)).rejects.toBeInstanceOf(FinancialCoreAdapterError);

    configureMockEnv({ FINANCIAL_CORE_CLIENT_API_KEY: undefined });
    await expect(getWalletByOwner(PLAYER_ID, PLAYER_ID, "client")).rejects.toMatchObject({
      code: "MISSING_CREDENTIALS",
    });

    configureMockEnv({ FINANCIAL_CORE_ADMIN_API_KEY: undefined });
    await expect(listReconciliations(10, "adm-1")).rejects.toMatchObject({
      code: "MISSING_CREDENTIALS",
    });
  });
});
