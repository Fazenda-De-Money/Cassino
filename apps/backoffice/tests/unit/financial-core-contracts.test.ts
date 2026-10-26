import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  FinancialCoreAdapterError,
  checkHealthz,
  checkReadyz,
  getReservationById,
  getTransactionById,
  getWalletByOwner,
  getWalletEntries,
  listReconciliations,
} from "@/lib/financial-core/client";
import { validateLoopbackBaseUrl } from "@/lib/financial-core/config";
import { isValidFinancialCoreSubject, mintFinancialCoreToken } from "@/lib/financial-core/token";
import { startMockFinancialCoreServer, type MockFinancialCoreServer } from "../helpers/mock-financial-core";

const WALLET_ID = "11111111-1111-4111-8111-111111111111";
const TX_ID = "33333333-3333-4333-8333-333333333333";
const RES_ID = "55555555-5555-4555-8555-555555555555";
const PLAYER_ID = "usr-player-1";

describe("Financial Core HS256 compatibility & contracts (MOCK_FINANCIAL_CORE_OPENAPI_SERVER)", () => {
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
    process.env.FINANCIAL_CORE_TOKEN_SECRET = mock.tokenSecret;
    process.env.FINANCIAL_CORE_TOKEN_ISSUER = mock.tokenIssuer;
    process.env.FINANCIAL_CORE_TOKEN_AUDIENCE = mock.tokenAudience;
    process.env.FINANCIAL_CORE_CLIENT_API_KEY = mock.clientKey;
    process.env.FINANCIAL_CORE_ADMIN_API_KEY = mock.adminKey;
    process.env.FINANCIAL_CORE_TIMEOUT_MS = "400";
    process.env.FINANCIAL_CORE_MAX_RETRIES = "1";
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  it("emits HS256 JWT (iss/aud/sub/role) and never transmits X-Actor-ID", async () => {
    configureMockEnv();
    const h = await checkHealthz();
    const r = await checkReadyz();
    expect(h.data.status).toBe("ok");
    expect(r.data).toEqual({ status: "ready", postgres: "up", redis: "up" });

    const wallet = await getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID });
    expect(wallet.currency).toBe("FCRED");
    expect(wallet.available_balance).toBe(18500);

    const entries = await getWalletEntries(WALLET_ID, { limit: 10 }, { mode: "player", subject: PLAYER_ID });
    expect(entries.items).toHaveLength(1);
    expect(entries.items[0].direction).toBe("CREDIT");

    const tx = await getTransactionById(TX_ID, "adm-1");
    expect(tx.id).toBe(TX_ID);

    const resv = await getReservationById(RES_ID, "adm-1");
    expect(resv.status).toBe("RESERVED");

    const recs = await listReconciliations(10, "adm-1");
    expect(recs[0].discrepancy_count).toBe(0);

    const v1Calls = mock.requests.filter((req) => req.path.startsWith("/v1/"));
    expect(v1Calls.every((req) => req.authScheme === "bearer_jwt" && !req.sawXActorIdHeader)).toBe(true);
    expect(v1Calls[0].principalRole).toBe("player");
    expect(v1Calls[0].principalSub).toBe(PLAYER_ID);
    expect(v1Calls[v1Calls.length - 1].principalRole).toBe("admin");
  });

  it("enforces owner_id == sub BOLA check on mock and rejects invalid subject / wrong issuer", async () => {
    configureMockEnv();
    await expect(
      getWalletByOwner(PLAYER_ID, { mode: "player", subject: "other-player" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
      upstreamCode: "forbidden",
    });

    expect(isValidFinancialCoreSubject("usr_alpha.01:lab-1")).toBe(true);
    expect(isValidFinancialCoreSubject("evil\nheader")).toBe(false);
    expect(() =>
      mintFinancialCoreToken({
        secret: mock.tokenSecret,
        issuer: mock.tokenIssuer,
        audience: mock.tokenAudience,
        subject: "bad\r\nsub",
        role: "player",
      }),
    ).toThrow("FINANCIAL_CORE_INVALID_SUBJECT");

    configureMockEnv({ FINANCIAL_CORE_TOKEN_ISSUER: "untrusted-issuer" });
    await expect(getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      httpStatus: 401,
    });
  });

  it("never escalates player requests to API key when token secret is missing", async () => {
    configureMockEnv({ FINANCIAL_CORE_TOKEN_SECRET: undefined });
    await expect(
      getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID }),
    ).rejects.toMatchObject({
      code: "MISSING_CREDENTIALS",
      httpStatus: 503,
    });
    expect(mock.requests).toHaveLength(0);

    // Admin fallback with API key works only when FINANCIAL_CORE_ADMIN_API_KEY is configured
    const recs = await listReconciliations(5, "adm-1");
    expect(recs).toHaveLength(1);
    expect(mock.requests[0].authScheme).toBe("api_key");
  });

  it("handles redis degraded, 503 unavailable, retry, timeout, malformed JSON and SSRF", async () => {
    configureMockEnv();
    mock.setMode("redis_degraded");
    const ready = await checkReadyz();
    expect(ready.data.redis).toBe("degraded");

    configureMockEnv({ FINANCIAL_CORE_MAX_RETRIES: "0" });
    mock.setMode("unavailable_503");
    await expect(getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID })).rejects.toMatchObject({
      code: "UNAVAILABLE",
      httpStatus: 503,
    });

    configureMockEnv({ FINANCIAL_CORE_MAX_RETRIES: "1" });
    mock.setMode("flaky_once_503");
    const wallet = await getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID });
    expect(wallet.owner_id).toBe(PLAYER_ID);

    configureMockEnv({ FINANCIAL_CORE_TIMEOUT_MS: "250", FINANCIAL_CORE_MAX_RETRIES: "0" });
    mock.setMode("timeout");
    await expect(getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID })).rejects.toMatchObject({
      code: "TIMEOUT",
      httpStatus: 504,
    });

    configureMockEnv();
    mock.setMode("invalid_json");
    await expect(getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID })).rejects.toMatchObject({
      code: "CONTRACT_MISMATCH",
    });

    expect(validateLoopbackBaseUrl("http://127.0.0.1:8080/").ok).toBe(true);
    expect(validateLoopbackBaseUrl("http://169.254.169.254/latest").ok).toBe(false);
    configureMockEnv({ FINANCIAL_CORE_BASE_URL: "https://evil.example.com" });
    await expect(getWalletByOwner(PLAYER_ID, { mode: "player", subject: PLAYER_ID })).rejects.toBeInstanceOf(
      FinancialCoreAdapterError,
    );
  });
});
