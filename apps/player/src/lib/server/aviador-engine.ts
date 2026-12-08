import "server-only";

import { z } from "zod";
import type { AviadorRoundView, AviadorSeedReveal, AviadorState } from "@/lib/aviador/contracts";
import { getPlayerServerConfig } from "./config";
import {
  resolveGameEngineTokenSigner,
  type GameEngineScope,
  type GameEngineTokenSigner,
} from "./game-engine-token";

export type { AviadorRoundView, AviadorSeedReveal, AviadorState } from "@/lib/aviador/contracts";

/**
 * Cliente BFF do "Aviador Esmeralda" para o Game Engine Go (:8081).
 * O motor sorteia o ponto de queda, controla o relógio do voo, decide o cash-out e liquida no
 * Financial Core; o BFF só autentica o jogador, guarda a sessão do motor e projeta a resposta.
 */
export const AVIADOR_MIN_STAKE_MINOR = 100;
export const AVIADOR_MAX_STAKE_MINOR = 100_000_000;
export const AVIADOR_MIN_CASHOUT_X100 = 101;
export const AVIADOR_MAX_CASHOUT_X100 = 960_000;
export const AVIADOR_MAX_WAIT_MS = 8_000;
export const AVIADOR_ROUND_ID_PATTERN = /^avi-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const MAX_TRACKED_PLAYERS = 5_000;
const ENGINE_WAIT_MARGIN_MS = 5_000;

export class AviadorEngineError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AviadorEngineError";
    this.status = status;
    this.code = code;
  }
}

const EngineCrashViewSchema = z.object({
  round_id: z.string().min(1),
  model_id: z.literal("crash"),
  model_version: z.string(),
  state: z.string().min(1),
  stake: z.number().int().nonnegative(),
  payout: z.number().int().nonnegative(),
  curve: z.string().min(1),
  growth_per_ms: z.number().positive(),
  min_cashout_x100: z.number().int().positive(),
  started_at_unix_ms: z.number().int().nonnegative(),
  server_now_unix_ms: z.number().int().positive(),
  elapsed_ms: z.number().int().nonnegative(),
  current_x100: z.number().int().positive(),
  auto_cashout_x100: z.number().int().positive().optional(),
  resolution: z.enum(["MANUAL_CASHOUT", "AUTO_CASHOUT", "CRASHED"]).optional(),
  cashout_x100: z.number().int().positive().optional(),
  resolved_at_ms: z.number().int().nonnegative().optional(),
  crash_x100: z.number().int().positive().optional(),
  crash_at_ms: z.number().int().nonnegative().optional(),
  server_seed_hash: z.string(),
  client_seed: z.string(),
  nonce: z.number().int().nonnegative(),
  outcome_integrity_hash: z.string().optional(),
});

const EngineSessionSchema = z.object({
  session: z.object({ session_id: z.string().min(1), player_id: z.string().min(1) }),
  session_token: z.string().min(1),
  seed_commitment: z.object({ server_seed_hash: z.string().min(1), client_seed: z.string() }),
});

const EngineRotateSchema = z.object({
  revealed_server_seed: z.string().min(1),
  new_commitment: z.object({ server_seed_hash: z.string().min(1), client_seed: z.string() }),
});

interface EngineSession {
  sessionId: string;
  sessionToken: string;
  serverSeedHash: string;
  clientSeed: string;
}

interface AviadorStore {
  sessions: Map<string, EngineSession>;
  pending: Map<string, Promise<EngineSession>>;
  activeRounds: Map<string, string>;
}

const STORE_KEY = Symbol.for("core-zero.player.aviador-engine-store");

function getStore(): AviadorStore {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: AviadorStore };
  holder[STORE_KEY] ??= { sessions: new Map(), pending: new Map(), activeRounds: new Map() };
  return holder[STORE_KEY];
}

function remember<V>(map: Map<string, V>, key: string, value: V): void {
  map.delete(key);
  map.set(key, value);
  if (map.size > MAX_TRACKED_PLAYERS) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

/** Uso exclusivo de testes: limpa sessões e voos rastreados em memória. */
export function resetAviadorEngineStoreForTests(): void {
  const store = getStore();
  store.sessions.clear();
  store.pending.clear();
  store.activeRounds.clear();
}

interface EngineContext {
  baseUrl: string;
  signer: GameEngineTokenSigner;
  timeoutMs: number;
}

function resolveEngineContext(): EngineContext {
  const cfg = getPlayerServerConfig();
  if (!cfg.gameEngine.url) {
    throw new AviadorEngineError(
      503,
      "GAME_ENGINE_NAO_CONFIGURADO",
      cfg.gameEngine.configError ?? "GAME_ENGINE_BASE_URL não configurada (esperado http://127.0.0.1:8081).",
    );
  }
  const signer = resolveGameEngineTokenSigner();
  if (!signer.ok) {
    throw new AviadorEngineError(503, "GAME_ENGINE_TOKEN_NAO_CONFIGURADO", signer.error);
  }
  return { baseUrl: cfg.gameEngine.url, signer: signer.signer, timeoutMs: cfg.timeoutMs };
}

function mapEngineFailure(status: number, code: string): AviadorEngineError {
  switch (code) {
    case "round_in_flight":
      return new AviadorEngineError(409, "VOO_EM_ANDAMENTO", "Você já tem um voo em andamento.");
    case "cashout_too_early":
      return new AviadorEngineError(409, "CASHOUT_ANTES_DE_1_01", "O cash-out só é liberado a partir de 1,01×.");
    case "round_not_found":
      return new AviadorEngineError(404, "VOO_NAO_ENCONTRADO", "Voo não encontrado nesta sessão do Game Engine.");
    case "wallet_not_found":
      return new AviadorEngineError(
        409,
        "CARTEIRA_NAO_PROVISIONADA",
        "Sua carteira FCRED ainda não foi provisionada no Financial Core.",
      );
    case "insufficient_funds":
      return new AviadorEngineError(422, "SALDO_INSUFICIENTE", "Saldo FCRED insuficiente para esta aposta.");
    case "invalid_request":
    case "invalid_json":
      return new AviadorEngineError(400, "APOSTA_INVALIDA", "Aposta recusada pelo Game Engine: parâmetros inválidos.");
    case "conflict":
      return new AviadorEngineError(409, "CONFLITO_DE_RODADA", "Esta rodada conflita com outra já registrada.");
    case "financial_core_unavailable":
      return new AviadorEngineError(503, "FINANCIAL_CORE_INDISPONIVEL", "Financial Core (127.0.0.1:8080) indisponível.");
    case "flight_unavailable":
      return new AviadorEngineError(503, "VOO_INDISPONIVEL", "O voo não pôde ser reconstruído; ele será reconciliado.");
    case "jwt_not_configured":
      return new AviadorEngineError(503, "GAME_ENGINE_JWT_NAO_CONFIGURADO", "O Game Engine está sem verificador JWT.");
    case "too_many_sessions":
      return new AviadorEngineError(429, "SESSOES_ESGOTADAS", "O Game Engine atingiu o limite de sessões.");
    case "forbidden":
      return new AviadorEngineError(403, "VOO_DE_OUTRA_SESSAO", "Este voo pertence a outra sessão do Game Engine.");
    default:
      break;
  }
  if (status === 401 || status === 403) {
    return new AviadorEngineError(502, "GAME_ENGINE_NAO_AUTORIZOU", "O Game Engine recusou a credencial do BFF.");
  }
  return new AviadorEngineError(502, "GAME_ENGINE_ERRO", `Game Engine respondeu HTTP ${status}.`);
}

interface EngineCall {
  method: "GET" | "POST";
  path: string;
  playerId: string;
  scopes: readonly GameEngineScope[];
  session?: EngineSession;
  body?: unknown;
  timeoutMs?: number;
}

async function callEngine(ctx: EngineContext, call: EngineCall): Promise<unknown> {
  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${ctx.signer.sign(call.playerId, call.scopes)}`,
  };
  if (call.body !== undefined) headers["content-type"] = "application/json";
  if (call.session) {
    headers["x-session-id"] = call.session.sessionId;
    headers["x-session-token"] = call.session.sessionToken;
  }

  let res: Response;
  try {
    res = await fetch(`${ctx.baseUrl}${call.path}`, {
      method: call.method,
      headers,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(call.timeoutMs ?? ctx.timeoutMs),
    });
  } catch {
    throw new AviadorEngineError(503, "GAME_ENGINE_OFFLINE", "Game Engine (127.0.0.1:8081) indisponível em loopback.");
  }

  const payload: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const code = typeof (payload as { code?: unknown } | null)?.code === "string" ? (payload as { code: string }).code : "";
    if (res.status === 401 && code === "unauthorized" && call.session) {
      throw new SessionRejected();
    }
    throw mapEngineFailure(res.status, code);
  }
  return payload;
}

/** A sessão do motor expirou ou o motor reiniciou (o registro de sessões vive em memória). */
class SessionRejected extends Error {}

function projectRound(raw: unknown): AviadorRoundView {
  const parsed = EngineCrashViewSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AviadorEngineError(502, "GAME_ENGINE_RESPOSTA_INVALIDA", "Resposta do Game Engine fora do contrato do voo.");
  }
  const v = parsed.data;
  return {
    roundId: v.round_id,
    state: v.state,
    stakeMinor: v.stake,
    payoutMinor: v.payout,
    curve: v.curve,
    growthPerMs: v.growth_per_ms,
    minCashoutX100: v.min_cashout_x100,
    startedAtUnixMs: v.started_at_unix_ms,
    serverNowUnixMs: v.server_now_unix_ms,
    elapsedMs: v.elapsed_ms,
    currentX100: v.current_x100,
    autoCashoutX100: v.auto_cashout_x100 ?? null,
    resolution: v.resolution ?? null,
    cashoutX100: v.cashout_x100 ?? null,
    resolvedAtMs: v.resolved_at_ms ?? null,
    crashX100: v.crash_x100 ?? null,
    crashAtMs: v.crash_at_ms ?? null,
    fairness: {
      modelVersion: v.model_version,
      serverSeedHash: v.server_seed_hash,
      clientSeed: v.client_seed,
      nonce: v.nonce,
      outcomeIntegrityHash: v.outcome_integrity_hash ?? null,
    },
  };
}

async function createSession(ctx: EngineContext, playerId: string): Promise<EngineSession> {
  const raw = await callEngine(ctx, {
    method: "POST",
    path: "/v1/sessions",
    playerId,
    scopes: ["game:session:write"],
    body: { player_id: playerId },
  });
  const parsed = EngineSessionSchema.safeParse(raw);
  if (!parsed.success || parsed.data.session.player_id !== playerId) {
    throw new AviadorEngineError(502, "GAME_ENGINE_RESPOSTA_INVALIDA", "Sessão do Game Engine fora do contrato.");
  }
  return {
    sessionId: parsed.data.session.session_id,
    sessionToken: parsed.data.session_token,
    serverSeedHash: parsed.data.seed_commitment.server_seed_hash,
    clientSeed: parsed.data.seed_commitment.client_seed,
  };
}

async function ensureSession(ctx: EngineContext, playerId: string): Promise<EngineSession> {
  const store = getStore();
  const cached = store.sessions.get(playerId);
  if (cached) return cached;
  const inFlight = store.pending.get(playerId);
  if (inFlight) return inFlight;

  const creation = createSession(ctx, playerId)
    .then((session) => {
      remember(store.sessions, playerId, session);
      return session;
    })
    .finally(() => {
      store.pending.delete(playerId);
    });
  store.pending.set(playerId, creation);
  return creation;
}

function dropSession(playerId: string, session: EngineSession): void {
  const store = getStore();
  if (store.sessions.get(playerId)?.sessionId === session.sessionId) {
    store.sessions.delete(playerId);
  }
}

async function withSession<T>(ctx: EngineContext, playerId: string, op: (s: EngineSession) => Promise<T>): Promise<T> {
  const session = await ensureSession(ctx, playerId);
  try {
    return await op(session);
  } catch (err) {
    if (!(err instanceof SessionRejected)) throw err;
    dropSession(playerId, session);
  }
  const fresh = await ensureSession(ctx, playerId);
  try {
    return await op(fresh);
  } catch (err) {
    if (err instanceof SessionRejected) {
      dropSession(playerId, fresh);
      throw new AviadorEngineError(502, "GAME_ENGINE_NAO_AUTORIZOU", "O Game Engine recusou a sessão recém-criada.");
    }
    throw err;
  }
}

function trackRound(playerId: string, view: AviadorRoundView): void {
  const store = getStore();
  if (view.state === "IN_FLIGHT") {
    remember(store.activeRounds, playerId, view.roundId);
  } else if (store.activeRounds.get(playerId) === view.roundId) {
    store.activeRounds.delete(playerId);
  }
}

export interface AviadorBetInput {
  roundId: string;
  stakeMinor: number;
  autoCashoutX100: number | null;
}

export async function startAviadorFlight(playerId: string, input: AviadorBetInput): Promise<AviadorRoundView> {
  const ctx = resolveEngineContext();
  const view = await withSession(ctx, playerId, async (session) =>
    projectRound(
      await callEngine(ctx, {
        method: "POST",
        path: "/v1/crash/rounds",
        playerId,
        scopes: ["game:round:play"],
        session,
        body: {
          round_id: input.roundId,
          session_id: session.sessionId,
          player_id: playerId,
          stake: input.stakeMinor,
          auto_cashout_x100: input.autoCashoutX100 ?? 0,
        },
      }),
    ),
  );
  trackRound(playerId, view);
  return view;
}

export async function cashOutAviadorFlight(playerId: string, roundId: string): Promise<AviadorRoundView> {
  const ctx = resolveEngineContext();
  const view = await withSession(ctx, playerId, async (session) =>
    projectRound(
      await callEngine(ctx, {
        method: "POST",
        path: `/v1/crash/rounds/${encodeURIComponent(roundId)}/cashout`,
        playerId,
        scopes: ["game:round:play"],
        session,
      }),
    ),
  );
  trackRound(playerId, view);
  return view;
}

export async function getAviadorFlight(playerId: string, roundId: string, waitMs: number): Promise<AviadorRoundView> {
  const ctx = resolveEngineContext();
  const wait = Math.max(0, Math.min(AVIADOR_MAX_WAIT_MS, Math.trunc(waitMs)));
  const view = await withSession(ctx, playerId, async (session) =>
    projectRound(
      await callEngine(ctx, {
        method: "GET",
        path: `/v1/crash/rounds/${encodeURIComponent(roundId)}?wait_ms=${wait}`,
        playerId,
        scopes: ["game:round:read"],
        session,
        timeoutMs: wait + ENGINE_WAIT_MARGIN_MS,
      }),
    ),
  );
  trackRound(playerId, view);
  return view;
}

export async function getAviadorState(playerId: string): Promise<AviadorState> {
  const ctx = resolveEngineContext();
  const session = await ensureSession(ctx, playerId);
  const store = getStore();
  let activeRound: AviadorRoundView | null = null;
  const activeId = store.activeRounds.get(playerId);
  if (activeId) {
    try {
      const view = await getAviadorFlight(playerId, activeId, 0);
      activeRound = view.state === "IN_FLIGHT" ? view : null;
    } catch {
      store.activeRounds.delete(playerId);
    }
  }
  const current = store.sessions.get(playerId) ?? session;
  return {
    limits: {
      minStakeMinor: AVIADOR_MIN_STAKE_MINOR,
      maxStakeMinor: AVIADOR_MAX_STAKE_MINOR,
      minCashoutX100: AVIADOR_MIN_CASHOUT_X100,
      maxCashoutX100: AVIADOR_MAX_CASHOUT_X100,
    },
    seed: { serverSeedHash: current.serverSeedHash, clientSeed: current.clientSeed },
    activeRound,
  };
}

/** Revela a semente do servidor em uso (o motor recusa enquanto houver voo no ar) e passa a usar uma nova. */
export async function revealAviadorSeed(playerId: string): Promise<AviadorSeedReveal> {
  const ctx = resolveEngineContext();
  return withSession(ctx, playerId, async (session) => {
    const raw = await callEngine(ctx, {
      method: "POST",
      path: `/v1/sessions/${encodeURIComponent(session.sessionId)}/rotate-seed`,
      playerId,
      scopes: ["game:session:write"],
      session,
      body: {},
    });
    const parsed = EngineRotateSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AviadorEngineError(502, "GAME_ENGINE_RESPOSTA_INVALIDA", "Rotação de semente fora do contrato.");
    }
    const previousHash = session.serverSeedHash;
    const next = {
      serverSeedHash: parsed.data.new_commitment.server_seed_hash,
      clientSeed: parsed.data.new_commitment.client_seed,
    };
    const store = getStore();
    if (store.sessions.get(playerId)?.sessionId === session.sessionId) {
      remember(store.sessions, playerId, { ...session, ...next });
    }
    return {
      revealedServerSeed: parsed.data.revealed_server_seed,
      revealedServerSeedHash: previousHash,
      next,
    };
  });
}
