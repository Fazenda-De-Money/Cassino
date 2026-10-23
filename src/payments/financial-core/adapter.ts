import type { z } from 'zod';
import { computeFullJitterDelayMs } from '../resilience.js';
import { assertLoopbackFinancialCoreUrl, type FinancialCoreConfig } from './config.js';
import {
  FinancialCoreEntryHistoryPageSchema,
  FinancialCoreError,
  FinancialCoreErrorResponseSchema,
  FinancialCoreInvalidResponseError,
  FinancialCoreReadyzSchema,
  FinancialCoreReconciliationListSchema,
  FinancialCoreTransactionSchema,
  FinancialCoreWalletSchema,
  type FinancialCoreCallResult,
  type FinancialCoreClient,
  type FinancialCoreEntryHistoryPage,
  type FinancialCoreReconciliationReport,
  type FinancialCoreTransaction,
  type FinancialCoreWallet
} from './contracts.js';

export class HttpFinancialCoreAdapter implements FinancialCoreClient {
  private readonly baseUrl: string;

  constructor(private readonly config: FinancialCoreConfig) {
    this.baseUrl = assertLoopbackFinancialCoreUrl(config.baseUrl);
  }

  async probeReadiness(): Promise<{
    reachable: boolean;
    ready: boolean;
    postgres?: string;
    redis?: string;
    detail?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/readyz`, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.min(this.config.timeoutMs, 1000))
      });
      const text = await res.text();
      const json = safeParseJson(text);
      const parsed = FinancialCoreReadyzSchema.safeParse(json);
      if (!parsed.success) {
        return {
          reachable: true,
          ready: false,
          detail: `Resposta inválida em /readyz (status ${res.status})`
        };
      }
      return {
        reachable: true,
        ready: res.ok && parsed.data.status === 'ready',
        postgres: parsed.data.postgres,
        redis: parsed.data.redis,
        detail: `status=${parsed.data.status}`
      };
    } catch (error) {
      return {
        reachable: false,
        ready: false,
        detail: error instanceof Error ? error.message : String(error)
      };
    }
  }

  async getWalletByOwner(
    ownerId: string,
    currency = this.config.currency
  ): Promise<FinancialCoreWallet | null> {
    const query = new URLSearchParams({ currency });
    try {
      const res = await this.requestJson(
        'GET',
        `/v1/owners/${encodeURIComponent(ownerId)}/wallet?${query.toString()}`,
        { schema: FinancialCoreWalletSchema, role: 'client', retryable: true }
      );
      return res.data;
    } catch (error) {
      if (error instanceof FinancialCoreError && error.statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  async createWallet(params: {
    ownerId: string;
    currency?: string;
    idempotencyKey: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreWallet>> {
    return this.requestJson('POST', '/v1/wallets', {
      schema: FinancialCoreWalletSchema,
      role: 'client',
      idempotencyKey: params.idempotencyKey,
      retryable: true,
      body: {
        owner_id: params.ownerId,
        currency: params.currency ?? this.config.currency,
        metadata: params.metadata
      }
    });
  }

  async getOrCreatePlayerWallet(params: {
    ownerId: string;
    currency?: string;
    idempotencyKey: string;
  }): Promise<FinancialCoreWallet> {
    const currency = params.currency ?? this.config.currency;
    const existing = await this.getWalletByOwner(params.ownerId, currency);
    if (existing) return existing;

    try {
      const created = await this.createWallet({
        ownerId: params.ownerId,
        currency,
        idempotencyKey: params.idempotencyKey
      });
      return created.data;
    } catch (error) {
      // Corrida concorrente de criação: busca carteira já criada
      if (error instanceof FinancialCoreError && error.statusCode === 409) {
        const raced = await this.getWalletByOwner(params.ownerId, currency);
        if (raced) return raced;
      }
      throw error;
    }
  }

  async grantCredits(params: {
    walletId: string;
    amount: number;
    referenceId: string;
    idempotencyKey: string;
    description?: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreTransaction>> {
    return this.requestJson('POST', '/v1/grants', {
      schema: FinancialCoreTransactionSchema,
      role: 'admin',
      idempotencyKey: params.idempotencyKey,
      retryable: true,
      body: {
        wallet_id: params.walletId,
        amount: params.amount,
        reference_id: params.referenceId,
        description: params.description,
        metadata: params.metadata
      }
    });
  }

  async reverseTransaction(params: {
    transactionId: string;
    idempotencyKey: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  }): Promise<FinancialCoreCallResult<FinancialCoreTransaction>> {
    return this.requestJson(
      'POST',
      `/v1/transactions/${encodeURIComponent(params.transactionId)}/reverse`,
      {
        schema: FinancialCoreTransactionSchema,
        role: 'admin',
        idempotencyKey: params.idempotencyKey,
        retryable: true,
        body: {
          reason: params.reason,
          metadata: params.metadata
        }
      }
    );
  }

  async getTransaction(transactionId: string): Promise<FinancialCoreTransaction | null> {
    try {
      const res = await this.requestJson(
        'GET',
        `/v1/transactions/${encodeURIComponent(transactionId)}`,
        {
          schema: FinancialCoreTransactionSchema,
          role: 'client',
          retryable: true
        }
      );
      return res.data;
    } catch (error) {
      if (error instanceof FinancialCoreError && error.statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  async listWalletEntries(walletId: string, limit = 50): Promise<FinancialCoreEntryHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) });
    const res = await this.requestJson(
      'GET',
      `/v1/wallets/${encodeURIComponent(walletId)}/entries?${query.toString()}`,
      {
        schema: FinancialCoreEntryHistoryPageSchema,
        role: 'client',
        retryable: true
      }
    );
    return res.data;
  }

  async listReconciliations(): Promise<FinancialCoreReconciliationReport[]> {
    const res = await this.requestJson('GET', '/v1/reconciliations', {
      schema: FinancialCoreReconciliationListSchema,
      role: 'admin',
      retryable: true
    });
    return res.data.items;
  }

  private async requestJson<TSchema extends z.ZodTypeAny>(
    method: 'GET' | 'POST',
    path: string,
    opts: {
      schema: TSchema;
      role: 'client' | 'admin';
      idempotencyKey?: string;
      body?: Record<string, unknown>;
      retryable: boolean;
    }
  ): Promise<FinancialCoreCallResult<z.infer<TSchema>>> {
    const maxAttempts = opts.retryable ? 1 + this.config.maxRetries : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.executeOnce(method, path, opts);
      } catch (error) {
        lastError = error;
        const canRetry =
          attempt < maxAttempts &&
          error instanceof FinancialCoreError &&
          error.retryable;
        if (!canRetry) {
          throw error;
        }
        const delayMs = computeFullJitterDelayMs(15, attempt, 300);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new FinancialCoreError(503, 'FINANCIAL_CORE_UNAVAILABLE', String(lastError), true);
  }

  private async executeOnce<TSchema extends z.ZodTypeAny>(
    method: 'GET' | 'POST',
    path: string,
    opts: {
      schema: TSchema;
      role: 'client' | 'admin';
      idempotencyKey?: string;
      body?: Record<string, unknown>;
    }
  ): Promise<FinancialCoreCallResult<z.infer<TSchema>>> {
    const headers: Record<string, string> = {
      Accept: 'application/json'
    };
    const apiKey =
      opts.role === 'admin'
        ? this.config.adminApiKey
        : this.config.clientApiKey ?? this.config.adminApiKey;

    if (apiKey) {
      headers['X-API-Key'] = apiKey;
    } else if (!this.config.allowInsecureLoopbackNoAuth) {
      throw new FinancialCoreError(
        500,
        'FINANCIAL_CORE_CREDENTIALS_MISSING',
        `Credencial loopback ausente para papel '${opts.role}' no Financial Core`,
        false
      );
    }

    if (opts.idempotencyKey) {
      headers['Idempotency-Key'] = opts.idempotencyKey;
    }
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(this.config.timeoutMs)
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw new FinancialCoreError(503, 'FINANCIAL_CORE_TRANSPORT_ERROR', msg, true);
    }

    const rawText = await response.text();
    const json = safeParseJson(rawText);
    if (json === INVALID_JSON_SENTINEL) {
      throw new FinancialCoreInvalidResponseError(
        `Financial Core retornou JSON inválido em ${method} ${path}`
      );
    }

    if (!response.ok) {
      const parsedErr = FinancialCoreErrorResponseSchema.safeParse(json);
      const errObj = parsedErr.success ? parsedErr.data : {};
      const code =
        errObj.code ??
        (typeof errObj.error === 'object' && errObj.error?.code ? errObj.error.code : undefined) ??
        `http_${response.status}`;
      const message =
        typeof errObj.error === 'string'
          ? errObj.error
          : (errObj.error?.message ?? `Erro HTTP ${response.status} do Financial Core`);
      const retryable = response.status === 429 || response.status >= 500;
      throw new FinancialCoreError(response.status, code, message, retryable);
    }

    const parsedBody = opts.schema.safeParse(json);
    if (!parsedBody.success) {
      throw new FinancialCoreInvalidResponseError(
        `Contrato inesperado do Financial Core em ${method} ${path}: ${parsedBody.error.message}`
      );
    }

    const idempotentReplay =
      response.headers.get('idempotent-replay')?.toLowerCase() === 'true';

    return {
      data: parsedBody.data,
      idempotentReplay
    };
  }
}

const INVALID_JSON_SENTINEL = Symbol('invalid_json');

function safeParseJson(rawText: string): unknown {
  if (rawText.trim() === '') return {};
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    return INVALID_JSON_SENTINEL;
  }
}
