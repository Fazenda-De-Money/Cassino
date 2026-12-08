import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AviadorEngineError,
  getAviadorFlight,
  getAviadorState,
  resetAviadorEngineStoreForTests,
  startAviadorFlight,
} from "@/lib/server/aviador-engine";
import { hasValidDoubleSubmitCsrf, requireAviadorPlayer } from "@/lib/server/aviador-route";
import { GAME_ENGINE_TOKEN_TTL_SECONDS, resolveGameEngineTokenSigner } from "@/lib/server/game-engine-token";

const SECRET = "lab-secret-for-aviador-tests-0123456789";
const ENGINE = "http://127.0.0.1:18081";
const PLAYER = "usr_alpha-01";
const ROUND = "avi-0b4c1a52-7f3e-4d2a-9c11-5e6f7a8b9c0d";
const originalFetch = globalThis.fetch;

function decode(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

function engineView(overrides: Record<string, unknown> = {}) {
  return {
    round_id: ROUND,
    session_id: "sess_abc",
    model_id: "crash",
    model_version: "v1.0.0",
    model_spec_digest: "digest",
    state: "IN_FLIGHT",
    stake: 1000,
    payout: 0,
    curve: "exp_v1",
    growth_per_ms: 0.00012,
    min_cashout_x100: 101,
    started_at_unix_ms: 1_765_000_000_000,
    server_now_unix_ms: 1_765_000_000_250,
    elapsed_ms: 250,
    current_x100: 103,
    server_seed_hash: "a".repeat(64),
    client_seed: "client-seed",
    nonce: 1,
    ...overrides,
  };
}

const SESSION_BODY = {
  session: { session_id: "sess_abc", player_id: PLAYER },
  session_token: "tok_session_secret",
  seed_commitment: { server_seed_hash: "a".repeat(64), client_seed: "client-seed" },
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  process.env.GAME_ENGINE_BASE_URL = ENGINE;
  process.env.GAME_ENGINE_TOKEN_SECRET = SECRET;
  process.env.GAME_ENGINE_TOKEN_ISSUER = "core-zero-pam";
  resetAviadorEngineStoreForTests();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.GAME_ENGINE_BASE_URL;
  delete process.env.GAME_ENGINE_TOKEN_SECRET;
  delete process.env.GAME_ENGINE_TOKEN_ISSUER;
  vi.restoreAllMocks();
});

describe("Aviador Esmeralda — token HS256 do Game Engine", () => {
  it("assina claims de jogador com audience exclusiva, jti e validade curta", () => {
    const resolved = resolveGameEngineTokenSigner({ GAME_ENGINE_TOKEN_SECRET: SECRET });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    const token = resolved.signer.sign(PLAYER, ["game:round:play"], 1_765_000_000_000);
    const [h, p, sig] = token.split(".");
    expect(decode(h!)).toEqual({ alg: "HS256", typ: "JWT" });
    const claims = decode(p!);
    expect(claims).toMatchObject({
      iss: "core-zero-pam",
      sub: PLAYER,
      aud: "core-zero-game-engine",
      role: "player",
      scopes: ["game:round:play"],
      iat: 1_765_000_000,
    });
    expect(claims.exp).toBe(1_765_000_000 + GAME_ENGINE_TOKEN_TTL_SECONDS);
    expect(typeof claims.jti).toBe("string");
    expect(sig).toBe(createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url"));
  });

  it("recusa segredo curto e sujeito fora do formato aceito pelo motor", () => {
    expect(resolveGameEngineTokenSigner({ GAME_ENGINE_TOKEN_SECRET: "curto" }).ok).toBe(false);
    const resolved = resolveGameEngineTokenSigner({ GAME_ENGINE_TOKEN_SECRET: SECRET });
    if (!resolved.ok) throw new Error("esperado signer válido");
    expect(() => resolved.signer.sign("jogador com espaço", ["game:round:read"])).toThrow();
  });
});

describe("Aviador Esmeralda — cliente BFF do Game Engine", () => {
  it("cria a sessão uma vez, decola com token + sessão e projeta o voo sem segredos", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      if (String(url).endsWith("/v1/sessions")) return json(201, SESSION_BODY);
      return json(200, engineView({ auto_cashout_x100: 200 }));
    }) as typeof fetch;

    const view = await startAviadorFlight(PLAYER, { roundId: ROUND, stakeMinor: 1000, autoCashoutX100: 200 });
    await startAviadorFlight(PLAYER, { roundId: ROUND, stakeMinor: 1000, autoCashoutX100: 200 });

    expect(calls.filter((c) => c.url.endsWith("/v1/sessions"))).toHaveLength(1);
    const bet = calls.find((c) => c.url === `${ENGINE}/v1/crash/rounds`)!;
    const headers = bet.init.headers as Record<string, string>;
    expect(headers["x-session-token"]).toBe("tok_session_secret");
    expect(headers.authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(decode(headers.authorization!.slice(7).split(".")[1]!).scopes).toEqual(["game:round:play"]);
    expect(JSON.parse(String(bet.init.body))).toEqual({
      round_id: ROUND,
      session_id: "sess_abc",
      player_id: PLAYER,
      stake: 1000,
      auto_cashout_x100: 200,
    });

    expect(view).toMatchObject({ roundId: ROUND, state: "IN_FLIGHT", stakeMinor: 1000, autoCashoutX100: 200, crashX100: null });
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("sess_abc");
    expect(serialized).not.toContain("tok_session_secret");
  });

  it("recria a sessão quando o motor reinicia (401 de sessão) e repete a chamada uma única vez", async () => {
    let sessions = 0;
    let bets = 0;
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/v1/sessions")) {
        sessions += 1;
        return json(201, { ...SESSION_BODY, session: { ...SESSION_BODY.session, session_id: `sess_${sessions}` } });
      }
      bets += 1;
      return bets === 1 ? json(401, { code: "unauthorized", error: "session not found" }) : json(200, engineView());
    }) as typeof fetch;

    await expect(startAviadorFlight(PLAYER, { roundId: ROUND, stakeMinor: 1000, autoCashoutX100: null })).resolves.toMatchObject({
      state: "IN_FLIGHT",
    });
    expect(sessions).toBe(2);
    expect(bets).toBe(2);
  });

  it("traduz erros do motor para mensagens do jogador", async () => {
    const cases: Array<[number, string, number, string]> = [
      [422, "insufficient_funds", 422, "SALDO_INSUFICIENTE"],
      [404, "wallet_not_found", 409, "CARTEIRA_NAO_PROVISIONADA"],
      [409, "round_in_flight", 409, "VOO_EM_ANDAMENTO"],
      [503, "financial_core_unavailable", 503, "FINANCIAL_CORE_INDISPONIVEL"],
    ];
    for (const [status, code, wantStatus, wantCode] of cases) {
      resetAviadorEngineStoreForTests();
      globalThis.fetch = vi.fn(async (url: string | URL | Request) =>
        String(url).endsWith("/v1/sessions") ? json(201, SESSION_BODY) : json(status, { code, error: "x" }),
      ) as typeof fetch;
      const err = await startAviadorFlight(PLAYER, { roundId: ROUND, stakeMinor: 1000, autoCashoutX100: null }).catch((e) => e);
      expect(err).toBeInstanceOf(AviadorEngineError);
      expect(err).toMatchObject({ status: wantStatus, code: wantCode });
    }
  });

  it("falha fechado sem URL do motor ou sem segredo do token", async () => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    delete process.env.GAME_ENGINE_TOKEN_SECRET;
    await expect(getAviadorState(PLAYER)).rejects.toMatchObject({ status: 503, code: "GAME_ENGINE_TOKEN_NAO_CONFIGURADO" });
    process.env.GAME_ENGINE_TOKEN_SECRET = SECRET;
    delete process.env.GAME_ENGINE_BASE_URL;
    await expect(getAviadorState(PLAYER)).rejects.toMatchObject({ status: 503, code: "GAME_ENGINE_NAO_CONFIGURADO" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("devolve o voo em andamento ao recarregar e o esquece depois do desfecho", async () => {
    let resolved = false;
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith("/v1/sessions")) return json(201, SESSION_BODY);
      if (u.endsWith("/v1/crash/rounds")) return json(200, engineView());
      expect(u).toContain(`/v1/crash/rounds/${ROUND}?wait_ms=`);
      return json(
        200,
        resolved
          ? engineView({
              state: "SETTLED",
              resolution: "CRASHED",
              crash_x100: 187,
              crash_at_ms: 5222,
              resolved_at_ms: 5222,
              current_x100: 187,
            })
          : engineView(),
      );
    }) as typeof fetch;

    await startAviadorFlight(PLAYER, { roundId: ROUND, stakeMinor: 1000, autoCashoutX100: null });
    expect((await getAviadorState(PLAYER)).activeRound?.roundId).toBe(ROUND);
    resolved = true;
    const done = await getAviadorFlight(PLAYER, ROUND, 8000);
    expect(done).toMatchObject({ state: "SETTLED", resolution: "CRASHED", crashX100: 187, cashoutX100: null });
    expect((await getAviadorState(PLAYER)).activeRound).toBeNull();
  });
});

describe("Aviador Esmeralda — guarda das rotas /api/aviador", () => {
  function post(headers: Record<string, string>) {
    return new NextRequest("http://127.0.0.1:3002/api/aviador/rounds", {
      method: "POST",
      headers: { host: "127.0.0.1:3002", ...headers },
    });
  }

  it("exige token CSRF de dupla submissão igual ao cookie", () => {
    expect(hasValidDoubleSubmitCsrf(post({ cookie: "cz_player_csrf=abc123", "x-csrf-token": "abc123" }))).toBe(true);
    expect(hasValidDoubleSubmitCsrf(post({ cookie: "cz_player_csrf=abc123", "x-csrf-token": "zzz999" }))).toBe(false);
    expect(hasValidDoubleSubmitCsrf(post({ "x-csrf-token": "abc123" }))).toBe(false);
  });

  it("barra mutação de outra origem ou sem CSRF antes de consultar o PAM", async () => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    const crossOrigin = await requireAviadorPlayer(
      post({ origin: "http://evil.example", cookie: "cz_player_csrf=abc", "x-csrf-token": "abc" }),
      { mutating: true },
    );
    expect(crossOrigin.ok).toBe(false);
    if (!crossOrigin.ok) expect(crossOrigin.response.status).toBe(403);

    const noCsrf = await requireAviadorPlayer(post({ origin: "http://127.0.0.1:3002" }), { mutating: true });
    expect(noCsrf.ok).toBe(false);
    if (!noCsrf.ok) {
      expect(noCsrf.response.status).toBe(403);
      expect(await noCsrf.response.json()).toEqual({
        error: { code: "CSRF_TOKEN_INVALIDO", message: "Token CSRF ausente ou inválido." },
      });
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
