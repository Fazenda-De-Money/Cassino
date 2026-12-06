import "server-only";
import type { z } from "zod";
import { getFinancialCoreConfig, type FinancialCoreConfig } from "./config";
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
import { isValidFinancialCoreSubject, mintFinancialCoreToken } from "./token";

export type FinancialCoreAuthContext =
  | { mode: "none" }
  | { mode: "player"; subject: string }
  | { mode: "service"; subject: string }
  | { mode: "admin"; subject: string };

export type FinancialCoreErrorCode =
  | "MISCONFIGURED"
  | "MISSING_CREDENTIALS"
  | "DISCONNECTED"
  | "TIMEOUT"
  | "UNAVAILABLE"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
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
  const flatErr = parsed.success && typeof parsed.data.error === "string" ? parsed.data.error : undefined;
  const nestedErr =
    parsed.success && parsed.data.error && typeof parsed.data.error === "object" ? parsed.data.error : undefined;
  const upstreamCode = (parsed.success ? parsed.data.code : undefined) ?? nestedErr?.code;
  const upstreamMessage = flatErr ?? nestedErr?.message;

  if (status === 401) {
    return new FinancialCoreAdapterError(
      "UNAUTHORIZED",
      upstreamMessage || "Credencial do Financial Core rejeitada.",
      401,
      upstreamCode,
    );
  }
  if (status === 403) {
    return new FinancialCoreAdapterError(
      "FORBIDDEN",
      upstreamMessage || "Acesso negado pelo Financial Core.",
      403,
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

function buildAuthHeaders(auth: FinancialCoreAuthContext, cfg: FinancialCoreConfig): Record<string, string> {
  if (auth.mode === "none") return {};

  if (!isValidFinancialCoreSubject(auth.subject)) {
    throw new FinancialCoreAdapterError(
      "MISCONFIGURED",
      "Identificador de sujeito inválido para emissão de credencial HS256.",
      400,
    );
  }

  if (auth.mode === "player") {
    if (!cfg.tokenSecret) {
      throw new FinancialCoreAdapterError(
        "MISSING_CREDENTIALS",
        "FINANCIAL_CORE_TOKEN_SECRET não configurado no BFF para autenticação HS256 de jogador.",
        503,
      );
    }
    const token = mintFinancialCoreToken({
      secret: cfg.tokenSecret,
      issuer: cfg.tokenIssuer,
      audience: cfg.tokenAudience,
      subject: auth.subject,
      role: "player",
      scopes: ["wallet:read", "wallet:entries:read", "ledger:tx:read", "reservation:read"],
    });
    return { Authorization: `Bearer ${token}` };
  }

  if (cfg.tokenSecret) {
    const scopes =
      auth.mode === "admin"
        ? [
            "ledger:admin",
            "wallet:read",
            "wallet:entries:read",
            "ledger:tx:read",
            "reservation:read",
            "audit:read",
            "reconcile:read",
            "metrics:read",
          ]
        : ["wallet:read", "wallet:entries:read", "ledger:tx:read", "reservation:read"];
    const token = mintFinancialCoreToken({
      secret: cfg.tokenSecret,
      issuer: cfg.tokenIssuer,
      audience: cfg.tokenAudience,
      subject: auth.subject,
      role: auth.mode,
      scopes,
    });
    return { Authorization: `Bearer ${token}` };
  }

  const fallbackKey = auth.mode === "admin" ? cfg.adminApiKey : cfg.clientApiKey;
  if (!fallbackKey) {
    const envName = auth.mode === "admin" ? "FINANCIAL_CORE_ADMIN_API_KEY" : "FINANCIAL_CORE_CLIENT_API_KEY";
    throw new FinancialCoreAdapterError(
      "MISSING_CREDENTIALS",
      `Credencial HS256 (FINANCIAL_CORE_TOKEN_SECRET) e fallback ${envName} ausentes no BFF.`,
      503,
    );
  }
  return { "X-API-Key": fallbackKey };
}

async function requestFinancialCore<T>(options: {
  path: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  auth: FinancialCoreAuthContext;
  allowRetry?: boolean;
}): Promise<{ data: T; latencyMs: number }> {
  const cfg = getFinancialCoreConfig();
  if (cfg.configError) {
    throw new FinancialCoreAdapterError("MISCONFIGURED", cfg.configError, 500);
  }

  const headers: Record<string, string> = {
    accept: "application/json",
    ...buildAuthHeaders(options.auth, cfg),
  };

  const maxAttempts = options.allowRetry === false ? 1 : 1 + cfg.maxRetries;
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
    auth: { mode: "none" },
    allowRetry: false,
  });
}

export function checkReadyz(): Promise<{ data: FinancialCoreReady; latencyMs: number }> {
  return requestFinancialCore({
    path: "/readyz",
    schema: FinancialCoreReadySchema,
    auth: { mode: "none" },
    allowRetry: false,
  });
}

export async function getWalletByOwner(
  ownerId: string,
  auth: Exclude<FinancialCoreAuthContext, { mode: "none" }>,
): Promise<FinancialCoreWallet> {
  const res = await requestFinancialCore({
    path: `/v1/owners/${encodeURIComponent(ownerId)}/wallet?currency=FCRED`,
    schema: FinancialCoreWalletSchema,
    auth,
  });
  return res.data;
}

export async function getWalletById(
  walletId: string,
  auth: Exclude<FinancialCoreAuthContext, { mode: "none" }>,
): Promise<FinancialCoreWallet> {
  const res = await requestFinancialCore({
    path: `/v1/wallets/${encodeURIComponent(walletId)}`,
    schema: FinancialCoreWalletSchema,
    auth,
  });
  return res.data;
}

export async function getWalletEntries(
  walletId: string,
  opts: { cursor?: number; limit?: number } | undefined,
  auth: Exclude<FinancialCoreAuthContext, { mode: "none" }>,
): Promise<FinancialCoreEntryHistoryPage> {
  const params = new URLSearchParams();
  if (opts?.cursor && opts.cursor > 0) params.set("cursor", String(opts.cursor));
  if (opts?.limit && opts.limit > 0) params.set("limit", String(Math.min(200, opts.limit)));
  const qs = params.toString();
  const res = await requestFinancialCore({
    path: `/v1/wallets/${encodeURIComponent(walletId)}/entries${qs ? `?${qs}` : ""}`,
    schema: FinancialCoreEntryHistoryPageSchema,
    auth,
  });
  return res.data;
}

export async function getTransactionById(
  transactionId: string,
  actorSubject: string,
): Promise<FinancialCoreTransaction> {
  const res = await requestFinancialCore({
    path: `/v1/transactions/${encodeURIComponent(transactionId)}`,
    schema: FinancialCoreTransactionSchema,
    auth: { mode: "admin", subject: actorSubject },
  });
  return res.data;
}

export async function getReservationById(
  reservationId: string,
  actorSubject: string,
): Promise<FinancialCoreReservation> {
  const res = await requestFinancialCore({
    path: `/v1/reservations/${encodeURIComponent(reservationId)}`,
    schema: FinancialCoreReservationSchema,
    auth: { mode: "admin", subject: actorSubject },
  });
  return res.data;
}

export async function listReconciliations(
  limit = 20,
  actorSubject: string,
): Promise<FinancialCoreReconciliationReport[]> {
  const boundedLimit = Math.max(1, Math.min(200, limit));
  const res = await requestFinancialCore({
    path: `/v1/reconciliations?limit=${boundedLimit}`,
    schema: FinancialCoreReconciliationListSchema,
    auth: { mode: "admin", subject: actorSubject },
  });
  return res.data.items;
}
