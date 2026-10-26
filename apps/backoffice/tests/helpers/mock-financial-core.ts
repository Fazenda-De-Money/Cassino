import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * MOCK_FINANCIAL_CORE_OPENAPI_SERVER
 * Servidor HTTP local exclusivo para testes de contrato e integracao.
 * Simula OpenAPI 3.1.0 + verificacao estrita JWT HS256 do Terminal 1 (internal/auth/token.go).
 */
export type MockFinancialCoreMode =
  | "healthy"
  | "redis_degraded"
  | "unavailable_503"
  | "timeout"
  | "invalid_json"
  | "inconsistent_schema"
  | "flaky_once_503";

export interface MockRequestLog {
  method: string;
  path: string;
  authScheme: "bearer_jwt" | "api_key" | "anonymous";
  principalRole: "player" | "service" | "admin" | "anonymous";
  principalSub: string;
  sawXActorIdHeader: boolean;
}

export interface MockFinancialCoreServer {
  marker: "MOCK_FINANCIAL_CORE_OPENAPI_SERVER";
  baseUrl: string;
  clientKey: string;
  adminKey: string;
  tokenSecret: string;
  tokenIssuer: string;
  tokenAudience: string;
  requests: MockRequestLog[];
  setMode: (mode: MockFinancialCoreMode) => void;
  close: () => Promise<void>;
}

const SAMPLE_IDS = {
  wallet1: "11111111-1111-4111-8111-111111111111",
  account1: "22222222-2222-4222-8222-222222222222",
  tx1: "33333333-3333-4333-8333-333333333333",
  entry1: "44444444-4444-4444-8444-444444444444",
  res1: "55555555-5555-4555-8555-555555555555",
  walletSystem: "66666666-6666-4666-8666-666666666666",
  rec1: "77777777-7777-4777-8777-777777777777",
};

const SUB_RE = /^[a-zA-Z0-9._:-]{1,64}$/;

function verifyMockHs256(
  token: string,
  secret: string,
  expectedIss: string,
  expectedAud: string,
): { role: "player" | "service" | "admin"; sub: string } | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  try {
    const hdr = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { alg?: string };
    if (hdr.alg !== "HS256") return null;

    const sig = Buffer.from(parts[2], "base64url");
    const expected = crypto.createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest();
    if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) return null;

    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      iss?: string;
      aud?: string;
      sub?: string;
      role?: string;
      iat?: number;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== expectedIss || claims.aud !== expectedAud) return null;
    if (!claims.exp || now > claims.exp + 30) return null;
    if (claims.iat && claims.iat > now + 30) return null;
    if (!claims.sub || !SUB_RE.test(claims.sub)) return null;
    if (claims.role !== "player" && claims.role !== "service" && claims.role !== "admin") return null;
    return { role: claims.role, sub: claims.sub };
  } catch {
    return null;
  }
}

export async function startMockFinancialCoreServer(
  initialOwnerId = "usr-player-1",
): Promise<MockFinancialCoreServer> {
  const clientKey = "mock-fc-client-key";
  const adminKey = "mock-fc-admin-key";
  const tokenSecret = "mock-fc-hs256-test-secret-32bytes-min";
  const tokenIssuer = "core-zero-pam";
  const tokenAudience = "core-zero-financial-core";
  let mode: MockFinancialCoreMode = "healthy";
  let flakyCount = 0;
  const requests: MockRequestLog[] = [];

  const sendJson = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const rawKey = req.headers["x-api-key"]?.toString().trim() ?? "";
    const authHeader = req.headers.authorization?.toString().trim() ?? "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";

    let authScheme: MockRequestLog["authScheme"] = "anonymous";
    let principalRole: MockRequestLog["principalRole"] = "anonymous";
    let principalSub = "";

    const matchKey = (k: string) => {
      if (k === adminKey) {
        authScheme = "api_key";
        principalRole = "admin";
        principalSub = "admin-api-key";
        return true;
      }
      if (k === clientKey) {
        authScheme = "api_key";
        principalRole = "service";
        principalSub = "client-api-key";
        return true;
      }
      return false;
    };

    if (rawKey) {
      matchKey(rawKey);
    } else if (bearer && !matchKey(bearer)) {
      const verified = verifyMockHs256(bearer, tokenSecret, tokenIssuer, tokenAudience);
      if (verified) {
        authScheme = "bearer_jwt";
        principalRole = verified.role;
        principalSub = verified.sub;
      }
    }

    requests.push({
      method: req.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      authScheme,
      principalRole,
      principalSub,
      sawXActorIdHeader: req.headers["x-actor-id"] !== undefined,
    });

    if (mode === "timeout") {
      await new Promise((r) => setTimeout(r, 800));
      if (!res.writableEnded) sendJson(res, 504, { code: "timeout", error: "delayed" });
      return;
    }
    if (mode === "invalid_json") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{invalid-json");
      return;
    }
    if (mode === "flaky_once_503" && flakyCount++ === 0) {
      sendJson(res, 503, { code: "transient", error: "retry me" });
      return;
    }
    if (mode === "unavailable_503") {
      if (url.pathname === "/readyz") {
        sendJson(res, 503, { status: "unavailable", postgres: "down" });
        return;
      }
      sendJson(res, 503, { code: "unavailable", error: "ledger offline" });
      return;
    }

    if (url.pathname === "/healthz") {
      sendJson(res, 200, { status: "ok" });
      return;
    }
    if (url.pathname === "/readyz") {
      sendJson(res, 200, { status: "ready", postgres: "up", redis: mode === "redis_degraded" ? "degraded" : "up" });
      return;
    }
    if (!url.pathname.startsWith("/v1/")) {
      sendJson(res, 404, { code: "not_found", error: "route not found" });
      return;
    }
    if (principalRole === "anonymous") {
      sendJson(res, 401, { code: "unauthorized", error: "valid API key or bearer token required" });
      return;
    }
    if (mode === "inconsistent_schema") {
      sendJson(res, 200, { wallet_id: "not-a-uuid", balance_string: "oops" });
      return;
    }

    const canAccessOwner = (ownerId: string) =>
      principalRole === "admin" || principalRole === "service" || (principalRole === "player" && principalSub === ownerId);

    const now = "2026-12-03T15:00:00Z";
    const walletPayload = (ownerId: string) => ({
      id: SAMPLE_IDS.wallet1,
      account_id: SAMPLE_IDS.account1,
      owner_id: ownerId,
      owner_type: "PLAYER",
      currency: "FCRED",
      available_balance: 18500,
      reserved_balance: 1500,
      posted_balance: 20000,
      version: 7,
      status: "ACTIVE",
      created_at: now,
      updated_at: now,
    });

    const ownerMatch = url.pathname.match(/^\/v1\/owners\/([^/]+)\/wallet$/);
    if (ownerMatch) {
      const targetOwner = decodeURIComponent(ownerMatch[1]);
      if (!canAccessOwner(targetOwner)) {
        sendJson(res, 403, { code: "forbidden", error: "actor is not authorized to access this wallet" });
        return;
      }
      if (targetOwner !== initialOwnerId) {
        sendJson(res, 404, { code: "not_found", error: "wallet not found" });
        return;
      }
      sendJson(res, 200, walletPayload(initialOwnerId));
      return;
    }
    if (url.pathname === `/v1/wallets/${SAMPLE_IDS.wallet1}`) {
      if (!canAccessOwner(initialOwnerId)) {
        sendJson(res, 403, { code: "forbidden", error: "actor is not authorized to access this wallet" });
        return;
      }
      sendJson(res, 200, walletPayload(initialOwnerId));
      return;
    }
    if (url.pathname === `/v1/wallets/${SAMPLE_IDS.wallet1}/entries`) {
      if (!canAccessOwner(initialOwnerId)) {
        sendJson(res, 403, { code: "forbidden", error: "actor is not authorized to access this wallet" });
        return;
      }
      sendJson(res, 200, {
        items: [
          {
            id: 42,
            entry_uid: SAMPLE_IDS.entry1,
            transaction_id: SAMPLE_IDS.tx1,
            transaction_type: "GRANT",
            reference_id: "grant-demo-42",
            description: "Concessao experimental auditada",
            direction: "CREDIT",
            amount: 20000,
            currency: "FCRED",
            balance_after: 20000,
            created_at: now,
          },
        ],
        next_cursor: null,
        has_more: false,
      });
      return;
    }
    if (url.pathname === `/v1/transactions/${SAMPLE_IDS.tx1}`) {
      if (principalRole !== "admin" && principalRole !== "service") {
        sendJson(res, 403, { code: "forbidden", error: "insufficient privileges" });
        return;
      }
      sendJson(res, 200, {
        id: SAMPLE_IDS.tx1,
        transaction_type: "GRANT",
        reference_id: "grant-demo-42",
        idempotency_key: "idem-42",
        description: "Concessao experimental auditada",
        metadata: { source: "MOCK_FINANCIAL_CORE_OPENAPI_SERVER" },
        created_at: now,
        entries: [],
      });
      return;
    }
    if (url.pathname === `/v1/reservations/${SAMPLE_IDS.res1}`) {
      if (principalRole !== "admin" && principalRole !== "service") {
        sendJson(res, 403, { code: "forbidden", error: "insufficient privileges" });
        return;
      }
      sendJson(res, 200, {
        id: SAMPLE_IDS.res1,
        source_wallet_id: SAMPLE_IDS.wallet1,
        destination_wallet_id: SAMPLE_IDS.walletSystem,
        amount: 1500,
        captured_amount: 0,
        currency: "FCRED",
        status: "RESERVED",
        reference_id: "round-res-99",
        idempotency_key: "idem-res-99",
        ledger_transaction_id: null,
        expires_at: "2026-12-03T16:00:00Z",
        resolved_at: null,
        metadata: {},
        created_at: now,
        updated_at: now,
      });
      return;
    }
    if (url.pathname === "/v1/reconciliations") {
      if (principalRole !== "admin") {
        sendJson(res, 403, { code: "forbidden", error: "admin privileges required" });
        return;
      }
      sendJson(res, 200, {
        items: [
          {
            id: SAMPLE_IDS.rec1,
            status: "CONSISTENT",
            wallets_checked: 1,
            transactions_checked: 1,
            reservations_checked: 1,
            total_debits: 20000,
            total_credits: 20000,
            discrepancy_count: 0,
            discrepancies: [],
            duration_ms: 8,
            started_at: now,
            finished_at: now,
          },
        ],
      });
      return;
    }
    sendJson(res, 404, { code: "not_found", error: "resource not found" });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;

  return {
    marker: "MOCK_FINANCIAL_CORE_OPENAPI_SERVER",
    baseUrl: `http://127.0.0.1:${address.port}`,
    clientKey,
    adminKey,
    tokenSecret,
    tokenIssuer,
    tokenAudience,
    requests,
    setMode: (next) => {
      mode = next;
      flakyCount = 0;
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
