import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";

const BASE_URL = __ENV.CORE_ZERO_BASE_URL || "http://127.0.0.1:8080";
const CLIENT_KEY = __ENV.CORE_ZERO_CLIENT_API_KEY || "core-zero-local-client-key";
const ADMIN_KEY = __ENV.CORE_ZERO_ADMIN_API_KEY || "core-zero-local-admin-key";

const ledgerOps = new Counter("ledger_http_ops");

export const options = {
  scenarios: {
    multi_wallet_transfers: {
      executor: "constant-vus",
      vus: 8,
      duration: "10s",
      exec: "multiWalletTransfer",
    },
    hot_wallet_contention: {
      executor: "constant-vus",
      vus: 8,
      duration: "10s",
      exec: "hotWalletTransfer",
    },
    two_phase_bet_cycle: {
      executor: "constant-vus",
      vus: 4,
      duration: "10s",
      exec: "twoPhaseReserveCapture",
    },
  },
  thresholds: {
    http_req_failed: ["rate==0"],
    checks: ["rate==1"],
    http_req_duration: ["p(95)<500"],
  },
};

function jsonHeaders(apiKey, idemKey) {
  const h = {
    "Content-Type": "application/json",
    "X-API-Key": apiKey,
  };
  if (idemKey) {
    h["Idempotency-Key"] = idemKey;
  }
  return h;
}

function createWallet(ownerId, runId) {
  const res = http.post(
    `${BASE_URL}/v1/wallets`,
    JSON.stringify({ owner_id: ownerId, currency: "FCRED" }),
    { headers: jsonHeaders(CLIENT_KEY, `k6-cw-${runId}-${ownerId}`) }
  );
  if (res.status !== 201 && res.status !== 200) {
    throw new Error(`createWallet(${ownerId}) status=${res.status}: ${res.body}`);
  }
  return res.json("id");
}

function grantCredits(walletId, amount, runId, tag) {
  const res = http.post(
    `${BASE_URL}/v1/grants`,
    JSON.stringify({
      wallet_id: walletId,
      amount,
      reference_id: `k6-grant-${runId}-${tag}`,
      description: "Seed k6 load test",
    }),
    { headers: jsonHeaders(ADMIN_KEY, `k6-grant-${runId}-${tag}`) }
  );
  if (res.status !== 201 && res.status !== 200) {
    throw new Error(`grantCredits(${tag}) status=${res.status}: ${res.body}`);
  }
}

export function setup() {
  const runId = `${Date.now()}`;
  const hotWalletId = createWallet(`k6-hot-${runId}`, runId);
  const sources = [];
  const sinks = [];
  for (let i = 0; i < 12; i++) {
    const src = createWallet(`k6-src-${runId}-${i}`, runId);
    const dst = createWallet(`k6-dst-${runId}-${i}`, runId);
    grantCredits(src, 100000000, runId, `src-${i}`);
    sources.push(src);
    sinks.push(dst);
  }
  return { runId, hotWalletId, sources, sinks };
}

export function multiWalletTransfer(data) {
  const idx = (__VU + __ITER) % data.sources.length;
  const idem = `k6-mw-${data.runId}-${__VU}-${__ITER}`;
  const res = http.post(
    `${BASE_URL}/v1/transfers`,
    JSON.stringify({
      from_wallet_id: data.sources[idx],
      to_wallet_id: data.sinks[idx],
      amount: 10,
      currency: "FCRED",
      reference_id: idem,
      description: "k6 multi wallet",
    }),
    { headers: jsonHeaders(CLIENT_KEY, idem) }
  );
  ledgerOps.add(1);
  check(res, { "multi_wallet 201": (r) => r.status === 201 });
}

export function hotWalletTransfer(data) {
  const idx = (__VU + __ITER) % data.sources.length;
  const idem = `k6-hw-${data.runId}-${__VU}-${__ITER}`;
  const res = http.post(
    `${BASE_URL}/v1/transfers`,
    JSON.stringify({
      from_wallet_id: data.sources[idx],
      to_wallet_id: data.hotWalletId,
      amount: 5,
      currency: "FCRED",
      reference_id: idem,
      description: "k6 hot wallet",
    }),
    { headers: jsonHeaders(CLIENT_KEY, idem) }
  );
  ledgerOps.add(1);
  check(res, { "hot_wallet 201": (r) => r.status === 201 });
}

export function twoPhaseReserveCapture(data) {
  const idx = (__VU + __ITER) % data.sources.length;
  const base = `k6-2p-${data.runId}-${__VU}-${__ITER}`;
  const resResv = http.post(
    `${BASE_URL}/v1/reservations`,
    JSON.stringify({
      source_wallet_id: data.sources[idx],
      destination_wallet_id: data.hotWalletId,
      amount: 20,
      currency: "FCRED",
      reference_id: base,
      ttl_seconds: 120,
    }),
    { headers: jsonHeaders(CLIENT_KEY, `${base}-r`) }
  );
  ledgerOps.add(1);
  const okReserve = check(resResv, { "reserve 201": (r) => r.status === 201 });
  if (!okReserve) return;

  const reservationId = resResv.json("id");
  const capRes = http.post(
    `${BASE_URL}/v1/reservations/${reservationId}/capture`,
    JSON.stringify({ amount: 15, description: "k6 partial capture" }),
    { headers: jsonHeaders(CLIENT_KEY, `${base}-c`) }
  );
  ledgerOps.add(1);
  check(capRes, { "capture 200": (r) => r.status === 200 });
}
