import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import * as adminDashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as fcOwnerWalletRoute from "@/app/api/v1/admin/financial/owners/[ownerId]/wallet/route";
import * as fcReservationRoute from "@/app/api/v1/admin/financial/reservations/[id]/route";
import * as fcTransactionRoute from "@/app/api/v1/admin/financial/transactions/[id]/route";
import * as fcWalletEntriesRoute from "@/app/api/v1/admin/financial/wallets/[walletId]/entries/route";
import * as adminReconciliationRoute from "@/app/api/v1/admin/reconciliation/route";
import * as adminServicesHealthRoute from "@/app/api/v1/admin/services/health/route";
import * as adminWalletsRoute from "@/app/api/v1/admin/wallets/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as pamTransactionsRoute from "@/app/api/v1/pam/transactions/route";
import * as pamWalletRoute from "@/app/api/v1/pam/wallet/route";
import { startMockFinancialCoreServer, type MockFinancialCoreServer } from "../helpers/mock-financial-core";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const WALLET_ID = "11111111-1111-4111-8111-111111111111";
const TX_ID = "33333333-3333-4333-8333-333333333333";
const RES_ID = "55555555-5555-4555-8555-555555555555";
const PLAYER_ALPHA_ID = "usr_player_alpha";

interface SessionJar {
  access: string;
  refresh: string;
  csrf: string;
  userId: string;
}

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const raw of list) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return out;
}

function makeReq(
  urlPath: string,
  opts: { method?: string; body?: unknown; jar?: SessionJar; headers?: Record<string, string> } = {},
): NextRequest {
  const method = opts.method || "GET";
  const headers = new Headers({ host: "127.0.0.1:3000", ...opts.headers });
  if (opts.jar) {
    headers.set("cookie", `igc_access=${opts.jar.access}; igc_refresh=${opts.jar.refresh}; igc_csrf=${opts.jar.csrf}`);
  }
  if (opts.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://127.0.0.1:3000${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function loginAs(email: string): Promise<SessionJar> {
  const res = await loginRoute.POST(
    makeReq("/api/v1/auth/login", { method: "POST", body: { email, password: LAB_DEFAULT_PASSWORD } }),
  );
  expect(res.status).toBe(200);
  const cookies = extractCookies(res);
  const body = (await res.json()) as { user: { id: string }; csrfToken: string };
  return {
    access: cookies.igc_access,
    refresh: cookies.igc_refresh,
    csrf: cookies.igc_csrf || body.csrfToken,
    userId: body.user.id,
  };
}

describe("Integração BFF Back-Office + Financial Core (MOCK_FINANCIAL_CORE_OPENAPI_SERVER + Offline)", () => {
  let mock: MockFinancialCoreServer;
  let dbFile = "";
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    mock = await startMockFinancialCoreServer(PLAYER_ALPHA_ID);
  });

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-fc-int-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
    process.env.FINANCIAL_CORE_BASE_URL = mock.baseUrl;
    process.env.FINANCIAL_CORE_TOKEN_SECRET = mock.tokenSecret;
    process.env.FINANCIAL_CORE_TOKEN_ISSUER = mock.tokenIssuer;
    process.env.FINANCIAL_CORE_TOKEN_AUDIENCE = mock.tokenAudience;
    process.env.FINANCIAL_CORE_CLIENT_API_KEY = mock.clientKey;
    process.env.FINANCIAL_CORE_ADMIN_API_KEY = mock.adminKey;
    process.env.FINANCIAL_CORE_TIMEOUT_MS = "400";
    process.env.FINANCIAL_CORE_MAX_RETRIES = "0";
    mock.setMode("healthy");
    mock.requests.length = 0;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
    process.env = { ...savedEnv };
  });

  afterAll(async () => {
    process.env = savedEnv;
    await mock.close();
  });

  it("1. Player consulta saldo e extrato reais FCRED junto ao PAM local simulado", async () => {
    const playerJar = await loginAs("player.alpha@lab.igaming.test");

    const wRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: playerJar }));
    expect(wRes.status).toBe(200);
    const wJson = await wRes.json();
    expect(wJson.localDataOrigin).toBe("SIMULATED_PAM_LOCAL");
    expect(wJson.wallet.available_credits).toBe(1500);
    expect(wJson.financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
    expect(wJson.financialCore.wallet.currency).toBe("FCRED");
    expect(wJson.financialCore.wallet.available_balance).toBe(18500);

    const tRes = await pamTransactionsRoute.GET(makeReq("/api/v1/pam/transactions", { jar: playerJar }));
    expect(tRes.status).toBe(200);
    const tJson = await tRes.json();
    expect(tJson.localDataOrigin).toBe("SIMULATED_PAM_LOCAL");
    expect(tJson.financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
    expect(tJson.financialCore.items).toHaveLength(1);
    expect(mock.requests.every((r) => r.authScheme === "bearer_jwt" && r.principalRole === "player")).toBe(true);
  });

  it("2. Bloqueia BOLA/IDOR no BFF antes de consultar o Financial Core", async () => {
    const alphaJar = await loginAs("player.alpha@lab.igaming.test");

    const r1 = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet?userId=usr_player_beta", { jar: alphaJar }));
    expect(r1.status).toBe(403);

    const r2 = await pamTransactionsRoute.GET(makeReq("/api/v1/pam/transactions?owner_id=usr_player_beta", { jar: alphaJar }));
    expect(r2.status).toBe(403);
    expect(mock.requests).toHaveLength(0);
  });

  it("3. Admin consulta owner, entries, transaction, reservation e reconciliacao com auditoria e X-Actor-ID", async () => {
    const adminJar = await loginAs("admin.one@lab.igaming.test");

    const owRes = await fcOwnerWalletRoute.GET(
      makeReq(`/api/v1/admin/financial/owners/${PLAYER_ALPHA_ID}/wallet`, { jar: adminJar }),
      { params: Promise.resolve({ ownerId: PLAYER_ALPHA_ID }) },
    );
    expect(owRes.status).toBe(200);
    expect((await owRes.json()).dataOrigin).toBe("LIVE_FINANCIAL_CORE");

    const entRes = await fcWalletEntriesRoute.GET(
      makeReq(`/api/v1/admin/financial/wallets/${WALLET_ID}/entries?limit=10`, { jar: adminJar }),
      { params: Promise.resolve({ walletId: WALLET_ID }) },
    );
    expect(entRes.status).toBe(200);
    expect((await entRes.json()).items).toHaveLength(1);

    const txRes = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${TX_ID}`, { jar: adminJar }),
      { params: Promise.resolve({ id: TX_ID }) },
    );
    expect(txRes.status).toBe(200);

    const resvRes = await fcReservationRoute.GET(
      makeReq(`/api/v1/admin/financial/reservations/${RES_ID}`, { jar: adminJar }),
      { params: Promise.resolve({ id: RES_ID }) },
    );
    expect(resvRes.status).toBe(200);

    const recRes = await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: adminJar }));
    expect(recRes.status).toBe(200);
    const recJson = await recRes.json();
    expect(recJson.localDataOrigin).toBe("SIMULATED_PAM_LOCAL");
    expect(recJson.financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
    expect(recJson.financialCore.items).toHaveLength(1);

    expect(mock.requests.every((r) => r.authScheme === "bearer_jwt" && r.principalRole === "admin" && r.principalSub === adminJar.userId && !r.sawXActorIdHeader)).toBe(true);
    const audits = getDb()
      .prepare("SELECT COUNT(*) as c FROM audit_logs WHERE action = 'ADMIN_FINANCIAL_CORE_QUERY' AND actor_id = ?")
      .get(adminJar.userId) as { c: number };
    expect(audits.c).toBe(5);
  });

  it("4 & 5. Nega nao autenticado (401), PLAYER (403) e SUPPORT sem permissao financeira (403)", async () => {
    const unauth = await adminServicesHealthRoute.GET(makeReq("/api/v1/admin/services/health"));
    expect(unauth.status).toBe(401);

    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const pHealth = await adminServicesHealthRoute.GET(makeReq("/api/v1/admin/services/health", { jar: playerJar }));
    expect(pHealth.status).toBe(403);

    const supportJar = await loginAs("support@lab.igaming.test");
    const sRecon = await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: supportJar }));
    expect(sRecon.status).toBe(403);

    const sTx = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${TX_ID}`, { jar: supportJar }),
      { params: Promise.resolve({ id: TX_ID }) },
    );
    expect(sTx.status).toBe(403);
  });

  it("6. Financial Core offline exibe DISCONNECTED explicito sem fabricar zero FCRED e preserva PAM local", async () => {
    process.env.FINANCIAL_CORE_BASE_URL = "http://127.0.0.1:59999";
    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const adminJar = await loginAs("admin.one@lab.igaming.test");

    const pwRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: playerJar }));
    const pwJson = await pwRes.json();
    expect(pwJson.wallet.available_credits).toBe(1500);
    expect(pwJson.financialCore.status).toBe("DISCONNECTED");
    expect(pwJson.financialCore.wallet).toBeNull();

    const wRes = await adminWalletsRoute.GET(makeReq("/api/v1/admin/wallets", { jar: adminJar }));
    const wJson = await wRes.json();
    expect(wJson.financialCoreSummary.status).toBe("DISCONNECTED");
    expect(wJson.items.every((r: { financialCoreWallet: unknown }) => r.financialCoreWallet === null)).toBe(true);
  });

  it("7 & 8. Distingue 503 UNAVAILABLE vs Redis DEGRADED, e trata timeout / JSON malformado", async () => {
    const adminJar = await loginAs("admin.one@lab.igaming.test");

    mock.setMode("redis_degraded");
    const degRes = await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: adminJar }));
    const degJson = await degRes.json();
    const fcDeg = degJson.servicesHealth.find((s: { id: string }) => s.id === "financial_core_http");
    expect(fcDeg.status).toBe("DEGRADED");

    mock.setMode("unavailable_503");
    const unRes = await adminServicesHealthRoute.GET(makeReq("/api/v1/admin/services/health", { jar: adminJar }));
    const unJson = await unRes.json();
    expect(unJson.services).toHaveLength(5);
    expect(unJson.services.find((s: { id: string }) => s.id === "financial_core_http").status).toBe("UNAVAILABLE");
    expect(unJson.services.find((s: { id: string }) => s.id === "pam_sqlite").status).toBe("ONLINE");
    expect(unJson.services.find((s: { id: string }) => s.id === "player_frontend_http").status).toBe("NOT_CONFIGURED");
    expect(unJson.services.find((s: { id: string }) => s.id === "game_engine_http").status).toBe("NOT_CONFIGURED");
    expect(unJson.services.find((s: { id: string }) => s.id === "payment_simulator_http").status).toBe("NOT_CONFIGURED");

    mock.setMode("healthy");
    process.env.FINANCIAL_CORE_BASE_URL = "http://127.0.0.1:59999";
    const offRes = await adminServicesHealthRoute.GET(makeReq("/api/v1/admin/services/health", { jar: adminJar }));
    const offJson = await offRes.json();
    expect(offJson.services.find((s: { id: string }) => s.id === "financial_core_http").status).toBe("OFFLINE");
    process.env.FINANCIAL_CORE_BASE_URL = mock.baseUrl;

    mock.setMode("timeout");
    process.env.FINANCIAL_CORE_TIMEOUT_MS = "250";
    const toRes = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${TX_ID}`, { jar: adminJar }),
      { params: Promise.resolve({ id: TX_ID }) },
    );
    expect(toRes.status).toBe(504);

    mock.setMode("invalid_json");
    const badJson = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${TX_ID}`, { jar: adminJar }),
      { params: Promise.resolve({ id: TX_ID }) },
    );
    expect(badJson.status).toBe(502);
  });

  it("9. Garante isolamento de credenciais (sem NEXT_PUBLIC_, server-only e MISCONFIGURED sem chave)", async () => {
    delete process.env.FINANCIAL_CORE_TOKEN_SECRET;
    delete process.env.FINANCIAL_CORE_ADMIN_API_KEY;
    const adminJar = await loginAs("admin.one@lab.igaming.test");

    const res = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${TX_ID}`, { jar: adminJar }),
      { params: Promise.resolve({ id: TX_ID }) },
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("MISSING_CREDENTIALS");

    const fcDir = path.resolve(process.cwd(), "src/lib/financial-core");
    for (const file of ["config.ts", "client.ts", "bff-service.ts"]) {
      const content = fs.readFileSync(path.join(fcDir, file), "utf8");
      expect(content).toContain('import "server-only"');
    }

    const srcRoot = path.resolve(process.cwd(), "src");
    const checkNoPublicSecret = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) checkNoPublicSecret(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          expect(text).not.toMatch(/NEXT_PUBLIC_[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD|FINANCIAL_CORE)/);
        }
      }
    };
    checkNoPublicSecret(srcRoot);
  });

  it("10. Ignora X-Actor-ID forjado, trata 404 nao provisionado, sessao revogada e suspensao", async () => {
    const alphaJar = await loginAs("player.alpha@lab.igaming.test");
    const betaJar = await loginAs("player.beta@lab.igaming.test");

    // X-Actor-ID forjado em entrada HTTP nao altera actor.id (alpha continua lendo apenas alpha; nada de X-Actor-ID sai ao Core)
    const spoofRes = await pamWalletRoute.GET(
      makeReq("/api/v1/pam/wallet", {
        jar: alphaJar,
        headers: { "x-actor-id": "usr_player_beta" },
      }),
    );
    expect(spoofRes.status).toBe(200);
    const spoofJson = await spoofRes.json();
    expect(spoofJson.financialCore.wallet.owner_id).toBe(PLAYER_ALPHA_ID);
    expect(mock.requests.every((r) => !r.sawXActorIdHeader && r.principalSub === PLAYER_ALPHA_ID)).toBe(true);

    // Jogador beta sem carteira no Core recebe 404 tratado como walletProvisioned=false sem zerar FCRED nem falsificar offline
    const betaRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: betaJar }));
    expect(betaRes.status).toBe(200);
    const betaJson = await betaRes.json();
    expect(betaJson.financialCore.status).toBe("CONNECTED");
    expect(betaJson.financialCore.wallet).toBeNull();
    expect(betaJson.financialCore.walletProvisioned).toBe(false);

    // Admin funciona apenas com HS256 secret (sem API keys)
    delete process.env.FINANCIAL_CORE_CLIENT_API_KEY;
    delete process.env.FINANCIAL_CORE_ADMIN_API_KEY;
    const adminJar = await loginAs("admin.one@lab.igaming.test");
    const walletsRes = await adminWalletsRoute.GET(makeReq("/api/v1/admin/wallets", { jar: adminJar }));
    expect(walletsRes.status).toBe(200);
    expect((await walletsRes.json()).financialCoreSummary.dataOrigin).toBe("LIVE_FINANCIAL_CORE");

    // Sessao revogada -> 401; usuario suspenso -> 403
    getDb().prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ?").run(new Date().toISOString(), alphaJar.userId);
    const revRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: alphaJar }));
    expect(revRes.status).toBe(401);

    getDb().prepare("UPDATE users SET status = 'VOLUNTARY_SUSPENDED' WHERE id = ?").run(betaJar.userId);
    const suspRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: betaJar }));
    expect(suspRes.status).toBe(403);
  });
});
