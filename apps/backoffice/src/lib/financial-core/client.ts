import "server-only";
import type { z } from "zod";
import { getFinancialCoreConfig, type FinancialCoreCredentialTier } from "./config";
import {
  FinancialCoreEntryHistoryPageSchema,
  FinancialCoreErrorSchema,
  FinancialCoreHealthSchema,
  FinancialCoreReadySchema,
  FinancialCoreReconciliationListSchema,
  FinancialCoreReservationSchema,
  FinancialCoreTransactionSchema,
  FinancialCoreWalletSchema,
  type FinancialCoreEntryHistoryPage,
  type FinancialCoreReady,
  type FinancialCoreReconciliationReport,
  type FinancialCoreReservation,
  type FinancialCoreTransaction,
  type FinancialCoreWallet,
} from "./contracts";

export type FinancialCoreErrorCode =
  | "MISCONFIGURED"
  | "MISSING_CREDENTIALS"
  | "DISCONNECTED"
  | "TIMEOUT"
  | "UNAVAILABLE"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "CONTRACT_MISMATCH"
  | "HTTP_ERROR";

export class FinancialCoreAdapterError extends Error {
  constructor(
    public readonly code: FinancialCoreErrorCode,
    message: string,
    public readonly httpStatus = 502,
    public readonly upstreamCode?: string,
  ) {
    super(message);
    this.name = "FinancialCoreAdapterError";
  }
}

export function sanitizeActorHeader(actorId?: string): string | undefined {
  if (!actorId) return undefined;
  const cleaned = actorId.replace(/[^a-zA-Z0-9._:@-]/g, "").slice(0, 64);
  return cleaned.length > 0 ? cleaned : undefined;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function mapNetworkError(err: unknown, timeoutMs: number): FinancialCoreAdapterError {
  if (err instanceof FinancialCoreAdapterError) return err;
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return new FinancialCoreAdapterError(
      "TIMEOUT",
      `Financial Core excedeu timeout de ${timeoutMs}ms.`,
      504,
    );
  }
  return new FinancialCoreAdapterError(
    "DISCONNECTED",
    "Financial Core local inacessivel (conexao recusada ou servico offline).",
    503,
  );
}

function parseJsonSafe(rawText: string): unknown {
  try {
    return JSON.parse(rawText);
  } catch {
    throw new FinancialCoreAdapterError(
      "CONTRACT_MISMATCH",
      "Resposta do Financial Core nao e JSON valido.",
      502,
    );
  }
}

function mapUpstreamFailure(status: number, body: unknown): FinancialCoreAdapterError {
  const parsed = FinancialCoreErrorSchema.safeParse(body);
  const upstreamCode = parsed.success ? parsed.data.error?.code : undefined;
  const upstreamMessage = parsed.success ? parsed.data.error?.message : undefined;

  if (status === 401 || status === 403) {
    return new FinancialCoreAdapterError(
      "UNAUTHORIZED",
      upstreamMessage || "Credencial do Financial Core rejeitada.",
      status,
      upstreamCode,
    );
  }
  if (status === 404) {
    return new FinancialCoreAdapterError(
      "NOT_FOUND",
      upstreamMessage || "Recurso nao encontrado no Financial Core.",
      404,
      upstreamCode,
    );
  }
  if (status === 503) {
    return new FinancialCoreAdapterError(
      "UNAVAILABLE",
      upstreamMessage || "Financial Core indisponivel (503).",
      503,
      upstreamCode,
    );
  }
  return new FinancialCoreAdapterError(
    "HTTP_ERROR",
    upstreamMessage || `Erro HTTP ${status} ao consultar Financial Core.`,
    502,
    upstreamCode,
  );
}

async function requestFinancialCore<T>(options: {
  path: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  tier: FinancialCoreCredentialTier;
  actorId?: string;
  allowRetry?: boolean;
}): Promise<{ data: T; latencyMs: number }> {
  const cfg = getFinancialCoreConfig();
  if (cfg.configError) {
    throw new FinancialCoreAdapterError("MISCONFIGURED", cfg.configError, 500);
  }

  let apiKey = "";
  if (options.tier === "client") {
    apiKey = cfg.clientApiKey;
  } else if (options.tier === "admin") {
    apiKey = cfg.adminApiKey;
  }

  if (options.tier !== "none" && !apiKey) {
    throw new FinancialCoreAdapterError(
      "MISSING_CREDENTIALS",
      `Credencial FINANCIAL_CORE_${options.tier.toUpperCase()}_API_KEY nao configurada no BFF.`,
      503,
    );
  }

  const maxAttempts = options.allowRetry === false ? 1 : 1 + cfg.maxRetries;
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey) headers["X-API-Key"] = apiKey;
  const safeActor = sanitizeActorHeader(options.actorId);
  if (safeActor) headers["X-Actor-ID"] = safeActor;

  const targetUrl = `${cfg.baseUrl}${options.path}`;
  let lastError: FinancialCoreAdapterError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const started = performance.now();
    try {
      const res = await fetch(targetUrl, {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      const latencyMs = Math.round(performance.now() - started);
      const rawText = await res.text();
      const body = rawText.length > 0 ? parseJsonSafe(rawText) : {};

      if (!res.ok) {
        const failure = mapUpstreamFailure(res.status, body);
        if (isRetryableStatus(res.status) && attempt + 1 < maxAttempts) {
          lastError = failure;
          await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
          continue;
        }
        throw failure;
      }

      const validated = options.schema.safeParse(body);
      if (!validated.success) {
        throw new FinancialCoreAdapterError(
          "CONTRACT_MISMATCH",
          `Divergencia de contrato em ${options.path}: ${validated.error.issues[0]?.message ?? "schema invalido"}`,
          502,
        );
      }
      return { data: validated.data, latencyMs };
    } catch (err) {
      const mapped = mapNetworkError(err, cfg.timeoutMs);
      if (
        (mapped.code === "TIMEOUT" || mapped.code === "DISCONNECTED") &&
        attempt + 1 < maxAttempts
      ) {
        lastError = mapped;
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
        continue;
      }
      throw mapped;
    }
  }

  throw lastError ?? new FinancialCoreAdapterError("UNAVAILABLE", "Falha ao consultar Financial Core.", 503);
}

export function checkHealthz(): Promise<{ data: { status: string }; latencyMs: number }> {
  return requestFinancialCore({
    path: "/healthz",
    schema: FinancialCoreHealthSchema,
    tier: "none",
    allowRetry: false,
  });
}

export function checkReadyz(): Promise<{ data: FinancialCoreReady; latencyMs: number }> {
  return requestFinancialCore({
    path: "/readyz",
    schema: FinancialCoreReadySchema,
    tier: "none",
    allowRetry: false,
  });
}

export async function getWalletByOwner(
  ownerId: string,
  actorId?: string,
  tier: "client" | "admin" = "client",
): Promise<FinancialCoreWallet> {
  const res = await requestFinancialCore({
    path: `/v1/owners/${encodeURIComponent(ownerId)}/wallet`,
    schema: FinancialCoreWalletSchema,
    tier,
    actorId,
  });
  return res.data;
}

export async function getWalletById(
  walletId: string,
  actorId?: string,
  tier: "client" | "admin" = "client",
): Promise<FinancialCoreWallet> {
  const res = await requestFinancialCore({
    path: `/v1/wallets/${encodeURIComponent(walletId)}`,
    schema: FinancialCoreWalletSchema,
    tier,
    actorId,
  });
  return res.data;
}

export async function getWalletEntries(
  walletId: string,
  opts?: { cursor?: number; limit?: number },
  actorId?: string,
  tier: "client" | "admin" = "client",
): Promise<FinancialCoreEntryHistoryPage> {
  const params = new URLSearchParams();
  if (opts?.cursor && opts.cursor > 0) params.set("cursor", String(opts.cursor));
  if (opts?.limit && opts.limit > 0) params.set("limit", String(Math.min(100, opts.limit)));
  const qs = params.toString();
  const res = await requestFinancialCore({
    path: `/v1/wallets/${encodeURIComponent(walletId)}/entries${qs ? `?${qs}` : ""}`,
    schema: FinancialCoreEntryHistoryPageSchema,
    tier,
    actorId,
  });
  return res.data;
}

export async function getTransactionById(
  transactionId: string,
  actorId?: string,
): Promise<FinancialCoreTransaction> {
  const res = await requestFinancialCore({
    path: `/v1/transactions/${encodeURIComponent(transactionId)}`,
    schema: FinancialCoreTransactionSchema,
    tier: "admin",
    actorId,
  });
  return res.data;
}

export async function getReservationById(
  reservationId: string,
  actorId?: string,
): Promise<FinancialCoreReservation> {
  const res = await requestFinancialCore({
    path: `/v1/reservations/${encodeURIComponent(reservationId)}`,
    schema: FinancialCoreReservationSchema,
    tier: "admin",
    actorId,
  });
  return res.data;
}

export async function listReconciliations(
  limit = 20,
  actorId?: string,
): Promise<FinancialCoreReconciliationReport[]> {
  const boundedLimit = Math.max(1, Math.min(100, limit));
  const res = await requestFinancialCore({
    path: `/v1/reconciliations?limit=${boundedLimit}`,
    schema: FinancialCoreReconciliationListSchema,
    tier: "admin",
    actorId,
  });
  return res.data.items;
}
