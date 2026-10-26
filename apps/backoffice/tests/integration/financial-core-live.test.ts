import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { hashPassword } from "@/lib/security/argon2";
import { mintFinancialCoreToken } from "@/lib/financial-core/token";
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

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const FC_BASE = (process.env.FINANCIAL_CORE_BASE_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
const FC_SECRET = (process.env.FINANCIAL_CORE_TOKEN_SECRET ?? "").trim();
const FC_ISS = (process.env.FINANCIAL_CORE_TOKEN_ISSUER ?? "core-zero-pam").trim() || "core-zero-pam";
const FC_AUD = (process.env.FINANCIAL_CORE_TOKEN_AUDIENCE ?? "core-zero-financial-core").trim() || "core-zero-financial-core";
const REQUIRE_LIVE = process.env.RUN_LIVE_FC_TESTS === "1";

interface SessionJar {
  access: string;
  refresh: string;
  csrf: string;
  userId: string;
}

function makeReq(urlPath: string, opts: { method?: string; body?: unknown; jar?: SessionJar; headers?: Record<string, string> } = {}) {
  const headers = new Headers({ host: "127.0.0.1:3000", ...opts.headers });
  if (opts.jar) {
    headers.set("cookie", `igc_access=${opts.jar.access}; igc_refresh=${opts.jar.refresh}; igc_csrf=${opts.jar.csrf}`);
  }
  if (opts.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`http://127.0.0.1:3000${urlPath}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function loginAs(email: string): Promise<SessionJar> {
  const res = await loginRoute.POST(
    makeReq("/api/v1/auth/login", { method: "POST", body: { email, password: LAB_DEFAULT_PASSWORD } }),
  );
  expect(res.status).toBe(200);
  const cookies: Record<string, string> = {};
  for (const raw of res.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  const body = (await res.json()) as { user: { id: string }; csrfToken: string };
  return { access: cookies.igc_access, refresh: cookies.igc_refresh, csrf: cookies.igc_csrf || body.csrfToken, userId: body.user.id };
}

function insertSyntheticPlayer(id: string, email: string, handle: string) {
  const db = getDb();
  const now = new Date().toISOString();
  const pwHash = hashPassword(LAB_DEFAULT_PASSWORD);
  db.prepare(
    `INSERT INTO users (id, email, synthetic_handle, display_name, password_hash, role, status, declared_birth_year, region_code, locale, timezone, mfa_enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'PLAYER', 'ACTIVE', 1994, 'BR-LAB', 'pt-BR', 'America/Sao_Paulo', 0, ?, ?)`,
  ).run(id, email, handle, `Jogador Live ${handle}`, pwHash, now, now);
  db.prepare(
    `INSERT INTO virtual_wallets (id, user_id, currency, available_credits, locked_credits, updated_at) VALUES (?, ?, 'VCR', 500, 0, ?)`,
  ).run(`wal_${id}`, id, now);
  db.prepare(`INSERT INTO reward_wallets (user_id, points_balance, updated_at) VALUES (?, 0, ?)`).run(id, now);
}

async function fcJson(method: string, route: string, token: string, body?: unknown, idemKey?: string) {
  const headers: Record<string, string> = { accept: "application/json", Authorization: `Bearer ${token}` };
  if (idemKey) headers["Idempotency-Key"] = idemKey;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${FC_BASE}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(3000),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

describe("Live Integration & HS256 AuthZ vs Financial Core (127.0.0.1:8080)", () => {
  let canRun = false;
  let dbFile = "";
  const tag = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const playerAId = `usr_t03_live_${tag}_a`;
  const playerBId = `usr_t03_live_${tag}_b`;
  const emailA = `t03.live.${tag}.a@lab.igaming.test`;
  const emailB = `t03.live.${tag}.b@lab.igaming.test`;
  let walletAId = "";
  let grantTxId = "";
  let reservationId = "";
  let adminToken = "";

  beforeAll(async () => {
    if (!FC_SECRET) {
      if (REQUIRE_LIVE) throw new Error("FINANCIAL_CORE_TOKEN_SECRET missing while RUN_LIVE_FC_TESTS=1");
      return;
    }
    try {
      const ready = await fetch(`${FC_BASE}/readyz`, { signal: AbortSignal.timeout(1500) });
      if (!ready.ok) {
        if (REQUIRE_LIVE) throw new Error(`Financial Core /readyz returned ${ready.status}`);
        return;
      }
    } catch (err) {
      if (REQUIRE_LIVE) throw err;
      return;
    }

    process.env.FINANCIAL_CORE_BASE_URL = FC_BASE;
    process.env.FINANCIAL_CORE_TOKEN_SECRET = FC_SECRET;
    process.env.FINANCIAL_CORE_TOKEN_ISSUER = FC_ISS;
    process.env.FINANCIAL_CORE_TOKEN_AUDIENCE = FC_AUD;
    process.env.FINANCIAL_CORE_TIMEOUT_MS = "2500";
    process.env.FINANCIAL_CORE_MAX_RETRIES = "0";

    dbFile = path.join("/tmp", `igc-fc-live-${tag}.db`);
    resetDbForTests(dbFile);
    getDb();
    insertSyntheticPlayer(playerAId, emailA, `syn_t03_${tag}_a`);
    insertSyntheticPlayer(playerBId, emailB, `syn_t03_${tag}_b`);

    adminToken = mintFinancialCoreToken({
      secret: FC_SECRET,
      issuer: FC_ISS,
      audience: FC_AUD,
      subject: "t03-live-test-runner",
      role: "admin",
      scopes: ["ledger:admin", "audit:read"],
    });

    const wA = await fcJson("POST", "/v1/wallets", adminToken, { owner_id: playerAId, currency: "FCRED" }, `t03-wa-${tag}`);
    expect(wA.status).toBe(201);
    walletAId = wA.json.id;

    const wB = await fcJson("POST", "/v1/wallets", adminToken, { owner_id: playerBId, currency: "FCRED" }, `t03-wb-${tag}`);
    expect(wB.status).toBe(201);

    const gA = await fcJson(
      "POST",
      "/v1/grants",
      adminToken,
      { wallet_id: walletAId, amount: 10000, reference_id: `t03-grant-${tag}`, description: "T03 live contract test" },
      `t03-ga-${tag}`,
    );
    expect(gA.status).toBe(201);
    grantTxId = gA.json.id;

    const house = await fcJson("GET", "/v1/owners/system:house/wallet?currency=FCRED", adminToken);
    expect(house.status).toBe(200);

    const resv = await fcJson(
      "POST",
      "/v1/reservations",
      adminToken,
      {
        source_wallet_id: walletAId,
        destination_wallet_id: house.json.id,
        amount: 1500,
        currency: "FCRED",
        reference_id: `t03-res-${tag}`,
        ttl_seconds: 120,
      },
      `t03-ra-${tag}`,
    );
    expect(resv.status).toBe(201);
    reservationId = resv.json.id;
    canRun = true;
  });

  afterAll(async () => {
    if (reservationId && adminToken) {
      await fcJson("POST", `/v1/reservations/${reservationId}/release`, adminToken, { reason: "cleanup" }, `t03-rel-${tag}`).catch(() => {});
    }
    if (dbFile) {
      resetDbForTests();
      fs.rmSync(dbFile, { force: true });
    }
  });

  it("reads real FCRED wallet balance, reserved amount, paginated entries and rejects BOLA/X-Actor-ID spoofing", async (ctx) => {
    if (!canRun) return ctx.skip();
    const jarA = await loginAs(emailA);

    const wRes = await pamWalletRoute.GET(makeReq("/api/v1/pam/wallet", { jar: jarA, headers: { "x-actor-id": playerBId } }));
    expect(wRes.status).toBe(200);
    const wJson = await wRes.json();
    expect(wJson.localDataOrigin).toBe("SIMULATED_PAM_LOCAL");
    expect(wJson.financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
    expect(wJson.financialCore.wallet.owner_id).toBe(playerAId);
    expect(wJson.financialCore.wallet.available_balance).toBe(8500);
    expect(wJson.financialCore.wallet.reserved_balance).toBe(1500);
    expect(wJson.financialCore.wallet.posted_balance).toBe(10000);

    const tRes = await pamTransactionsRoute.GET(makeReq("/api/v1/pam/transactions?limit=10", { jar: jarA }));
    expect(tRes.status).toBe(200);
    const tJson = await tRes.json();
    expect(tJson.financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
    expect(tJson.financialCore.items.length).toBeGreaterThanOrEqual(1);

    const bolaQuery = await pamWalletRoute.GET(makeReq(`/api/v1/pam/wallet?owner_id=${playerBId}`, { jar: jarA }));
    expect(bolaQuery.status).toBe(403);
  });

  it("verifies real Go Financial Core enforcement on BOLA, expired/tampered JWTs and admin-only routes", async (ctx) => {
    if (!canRun) return ctx.skip();
    const tokA = mintFinancialCoreToken({
      secret: FC_SECRET,
      issuer: FC_ISS,
      audience: FC_AUD,
      subject: playerAId,
      role: "player",
    });

    const bolaCore = await fcJson("GET", `/v1/owners/${playerBId}/wallet?currency=FCRED`, tokA);
    expect(bolaCore.status).toBe(403);

    const playerAdminCore = await fcJson("GET", "/v1/reconciliations?limit=1", tokA);
    expect(playerAdminCore.status).toBe(403);

    const badSig = `${tokA.slice(0, -4)}AAAA`;
    expect((await fcJson("GET", `/v1/owners/${playerAId}/wallet?currency=FCRED`, badSig)).status).toBe(401);

    const wrongIss = mintFinancialCoreToken({
      secret: FC_SECRET,
      issuer: "evil-issuer",
      audience: FC_AUD,
      subject: playerAId,
      role: "player",
    });
    expect((await fcJson("GET", `/v1/owners/${playerAId}/wallet?currency=FCRED`, wrongIss)).status).toBe(401);

    const nowSec = Math.floor(Date.now() / 1000);
    const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const p = Buffer.from(
      JSON.stringify({ iss: FC_ISS, aud: FC_AUD, sub: playerAId, role: "player", iat: nowSec - 120, exp: nowSec - 60 }),
    ).toString("base64url");
    const s = crypto.createHmac("sha256", FC_SECRET).update(`${h}.${p}`).digest("base64url");
    expect((await fcJson("GET", `/v1/owners/${playerAId}/wallet?currency=FCRED`, `${h}.${p}.${s}`)).status).toBe(401);

    const noneHdr = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    expect((await fcJson("GET", `/v1/owners/${playerAId}/wallet?currency=FCRED`, `${noneHdr}.${p}.sig`)).status).toBe(401);
  });

  it("enforces admin vs support vs player RBAC and validates live dashboard, wallets, tx, reservation and reconciliation", async (ctx) => {
    if (!canRun) return ctx.skip();
    const adminJar = await loginAs("admin.one@lab.igaming.test");
    const supportJar = await loginAs("support@lab.igaming.test");
    const jarB = await loginAs(emailB);

    expect((await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: jarB }))).status).toBe(403);
    expect((await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: supportJar }))).status).toBe(403);

    const healthRes = await adminServicesHealthRoute.GET(makeReq("/api/v1/admin/services/health", { jar: adminJar }));
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.services.find((s: { id: string }) => s.id === "financial_core_http").dataOrigin).toBe("LIVE_FINANCIAL_CORE");

    const dashRes = await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: adminJar }));
    expect(dashRes.status).toBe(200);

    const walRes = await adminWalletsRoute.GET(makeReq("/api/v1/admin/wallets?page=1&pageSize=10", { jar: adminJar }));
    expect(walRes.status).toBe(200);

    const owRes = await fcOwnerWalletRoute.GET(
      makeReq(`/api/v1/admin/financial/owners/${playerAId}/wallet`, { jar: adminJar }),
      { params: Promise.resolve({ ownerId: playerAId }) },
    );
    expect(owRes.status).toBe(200);
    expect((await owRes.json()).wallet.id).toBe(walletAId);

    const entRes = await fcWalletEntriesRoute.GET(
      makeReq(`/api/v1/admin/financial/wallets/${walletAId}/entries?limit=5`, { jar: adminJar }),
      { params: Promise.resolve({ walletId: walletAId }) },
    );
    expect(entRes.status).toBe(200);
    expect((await entRes.json()).items.length).toBeGreaterThanOrEqual(1);

    const txRes = await fcTransactionRoute.GET(
      makeReq(`/api/v1/admin/financial/transactions/${grantTxId}`, { jar: adminJar }),
      { params: Promise.resolve({ id: grantTxId }) },
    );
    expect(txRes.status).toBe(200);

    const resvRes = await fcReservationRoute.GET(
      makeReq(`/api/v1/admin/financial/reservations/${reservationId}`, { jar: adminJar }),
      { params: Promise.resolve({ id: reservationId }) },
    );
    expect(resvRes.status).toBe(200);
    expect((await resvRes.json()).reservation.status).toBe("PENDING");

    const recRes = await adminReconciliationRoute.GET(makeReq("/api/v1/admin/reconciliation", { jar: adminJar }));
    expect(recRes.status).toBe(200);
    expect((await recRes.json()).financialCore.dataOrigin).toBe("LIVE_FINANCIAL_CORE");
  });
});
