import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * MOCK_FINANCIAL_CORE_OPENAPI_SERVER
 * Servidor HTTP local exclusivo para testes de contrato e integracao.
 * Simula respostas do Financial Core (Go + OpenAPI 3.1.0) sem mascarar o servico real.
 */
export type MockFinancialCoreMode =
  | "healthy"
  | "redis_degraded"
  | "unavailable_503"
  | "timeout"
  | "invalid_json"
  | "inconsistent_schema"
  | "flaky_once_503";

export interface MockFinancialCoreServer {
  marker: "MOCK_FINANCIAL_CORE_OPENAPI_SERVER";
  baseUrl: string;
  clientKey: string;
  adminKey: string;
  requests: Array<{ method: string; path: string; actorId?: string; apiKeyRole: string }>;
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

export async function startMockFinancialCoreServer(
  initialOwnerId = "usr-player-1",
): Promise<MockFinancialCoreServer> {
  const clientKey = "mock-fc-client-key";
  const adminKey = "mock-fc-admin-key";
  let mode: MockFinancialCoreMode = "healthy";
  let flakyCount = 0;
  const requests: MockFinancialCoreServer["requests"] = [];

  const sendJson = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const rawKey = req.headers["x-api-key"]?.toString() ?? "";
    const apiKeyRole = rawKey === adminKey ? "admin" : rawKey === clientKey ? "client" : "anonymous";
    requests.push({
      method: req.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      actorId: req.headers["x-actor-id"]?.toString(),
      apiKeyRole,
    });

    if (mode === "timeout") {
      await new Promise((r) => setTimeout(r, 800));
      if (!res.writableEnded) sendJson(res, 504, { error: { code: "timeout", message: "delayed" } });
      return;
    }
    if (mode === "invalid_json") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{invalid-json");
      return;
    }
    if (mode === "flaky_once_503" && flakyCount++ === 0) {
      sendJson(res, 503, { error: { code: "transient", message: "retry me" } });
      return;
    }
    if (mode === "unavailable_503") {
      if (url.pathname === "/readyz") {
        sendJson(res, 503, { status: "unavailable", postgres: "down" });
        return;
      }
      sendJson(res, 503, { error: { code: "unavailable", message: "ledger offline" } });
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
      sendJson(res, 404, { error: { code: "not_found", message: "route not found" } });
      return;
    }
    if (apiKeyRole === "anonymous") {
      sendJson(res, 401, { error: { code: "unauthorized", message: "invalid api key" } });
      return;
    }
    if (mode === "inconsistent_schema") {
      sendJson(res, 200, { wallet_id: "not-a-uuid", balance_string: "oops" });
      return;
    }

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

    if (url.pathname === `/v1/owners/${encodeURIComponent(initialOwnerId)}/wallet`) {
      sendJson(res, 200, walletPayload(initialOwnerId));
      return;
    }
    if (url.pathname === `/v1/wallets/${SAMPLE_IDS.wallet1}`) {
      sendJson(res, 200, walletPayload(initialOwnerId));
      return;
    }
    if (url.pathname === `/v1/wallets/${SAMPLE_IDS.wallet1}/entries`) {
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
      if (apiKeyRole !== "admin") {
        sendJson(res, 403, { error: { code: "forbidden", message: "admin key required" } });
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
      if (apiKeyRole !== "admin") {
        sendJson(res, 403, { error: { code: "forbidden", message: "admin key required" } });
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
      if (apiKeyRole !== "admin") {
        sendJson(res, 403, { error: { code: "forbidden", message: "admin key required" } });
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
    sendJson(res, 404, { error: { code: "not_found", message: "resource not found" } });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;

  return {
    marker: "MOCK_FINANCIAL_CORE_OPENAPI_SERVER",
    baseUrl: `http://127.0.0.1:${address.port}`,
    clientKey,
    adminKey,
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
