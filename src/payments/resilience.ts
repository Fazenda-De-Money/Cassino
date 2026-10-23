import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow } from '../db/client.js';
import type { PaymentProviderName } from './provider.js';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerConfig {
  failureThreshold: number;
  openDurationMs: number;
  halfOpenSuccessThreshold: number;
}

export class CircuitOpenError extends Error {
  readonly code = 'CIRCUIT_OPEN';
  readonly statusCode = 503;
  readonly retryable = false;
  constructor(provider: string) {
    super(`Circuit breaker OPEN para provedor '${provider}'`);
    this.name = 'CircuitOpenError';
  }
}

export class DeadlineExceededError extends Error {
  readonly code = 'DEADLINE_EXCEEDED';
  readonly statusCode = 504;
  readonly retryable = false;
  constructor(cause?: Error) {
    super(`Deadline excedido antes da conclusão${cause ? `: ${cause.message}` : ''}`);
    this.name = 'DeadlineExceededError';
  }
}

export class RetryBudgetExhaustedError extends Error {
  readonly code = 'RETRY_BUDGET_EXHAUSTED';
  readonly statusCode = 503;
  readonly retryable = false;
  constructor(cause?: Error) {
    super(`Retry budget esgotado${cause ? `: ${cause.message}` : ''}`);
    this.name = 'RetryBudgetExhaustedError';
  }
}

export class RetryBudget {
  private timestamps: number[] = [];

  constructor(
    private readonly maxRetriesInWindow: number,
    private readonly windowMs: number
  ) {}

  tryAcquire(nowMs = Date.now()): boolean {
    const cutoff = nowMs - this.windowMs;
    this.timestamps = this.timestamps.filter((t) => t >= cutoff);
    if (this.timestamps.length >= this.maxRetriesInWindow) {
      return false;
    }
    this.timestamps.push(nowMs);
    return true;
  }
}

export function computeFullJitterDelayMs(
  baseMs: number,
  attempt: number,
  capMs = 30000,
  randomFn: () => number = Math.random
): number {
  const exp = Math.min(baseMs * Math.pow(2, attempt), capMs);
  return Math.floor(randomFn() * exp);
}

export function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const e = err as { retryable?: boolean; statusCode?: number; code?: string };
  if (e instanceof CircuitOpenError || e instanceof DeadlineExceededError || e instanceof RetryBudgetExhaustedError) {
    return false;
  }
  if (typeof e.retryable === 'boolean') {
    return e.retryable;
  }
  if (typeof e.statusCode === 'number') {
    if (e.statusCode === 408 || e.statusCode === 429) return true;
    if (e.statusCode >= 400 && e.statusCode < 500) return false;
    if (e.statusCode >= 500) return true;
  }
  return e.code === 'ETIMEDOUT' || e.code === 'ECONNRESET' || e.code === 'EAI_AGAIN';
}

export class CircuitBreakerStore {
  constructor(
    private readonly db: SqliteDatabase,
    private readonly config: CircuitBreakerConfig = {
      failureThreshold: 5,
      openDurationMs: 15000,
      halfOpenSuccessThreshold: 1
    }
  ) {}

  getState(provider: PaymentProviderName, nowMs = Date.now()): {
    state: CircuitState;
    failureCount: number;
    halfOpenSuccesses: number;
    openedAt: number | null;
  } {
    const row = toPlainRow<{
      state: CircuitState;
      failure_count: number;
      half_open_successes: number;
      opened_at: number | null;
    }>(this.db.prepare(`SELECT * FROM circuit_breakers WHERE provider = ?`).get(provider));

    if (!row) {
      this.db
        .prepare(
          `INSERT INTO circuit_breakers (provider, state, failure_count, half_open_successes, opened_at, updated_at)
           VALUES (?, 'CLOSED', 0, 0, NULL, ?)`
        )
        .run(provider, nowMs);
      return { state: 'CLOSED', failureCount: 0, halfOpenSuccesses: 0, openedAt: null };
    }

    if (
      row.state === 'OPEN' &&
      row.opened_at !== null &&
      nowMs - row.opened_at >= this.config.openDurationMs
    ) {
      this.db
        .prepare(
          `UPDATE circuit_breakers SET state = 'HALF_OPEN', half_open_successes = 0, updated_at = ? WHERE provider = ?`
        )
        .run(nowMs, provider);
      return {
        state: 'HALF_OPEN',
        failureCount: row.failure_count,
        halfOpenSuccesses: 0,
        openedAt: row.opened_at
      };
    }

    return {
      state: row.state,
      failureCount: row.failure_count,
      halfOpenSuccesses: row.half_open_successes,
      openedAt: row.opened_at
    };
  }

  canExecute(provider: PaymentProviderName, nowMs = Date.now()): boolean {
    const current = this.getState(provider, nowMs);
    return current.state !== 'OPEN';
  }

  recordSuccess(provider: PaymentProviderName, nowMs = Date.now()): CircuitState {
    const current = this.getState(provider, nowMs);
    if (current.state === 'HALF_OPEN') {
      const successes = current.halfOpenSuccesses + 1;
      if (successes >= this.config.halfOpenSuccessThreshold) {
        this.db
          .prepare(
            `UPDATE circuit_breakers
             SET state = 'CLOSED', failure_count = 0, half_open_successes = 0, opened_at = NULL, updated_at = ?
             WHERE provider = ?`
          )
          .run(nowMs, provider);
        return 'CLOSED';
      }
      this.db
        .prepare(`UPDATE circuit_breakers SET half_open_successes = ?, updated_at = ? WHERE provider = ?`)
        .run(successes, nowMs, provider);
      return 'HALF_OPEN';
    }

    this.db
      .prepare(
        `UPDATE circuit_breakers
         SET state = 'CLOSED', failure_count = 0, half_open_successes = 0, opened_at = NULL, updated_at = ?
         WHERE provider = ?`
      )
      .run(nowMs, provider);
    return 'CLOSED';
  }

  recordFailure(provider: PaymentProviderName, nowMs = Date.now()): CircuitState {
    const current = this.getState(provider, nowMs);
    if (current.state === 'HALF_OPEN') {
      this.db
        .prepare(
          `UPDATE circuit_breakers
           SET state = 'OPEN', failure_count = ?, half_open_successes = 0, opened_at = ?, updated_at = ?
           WHERE provider = ?`
        )
        .run(current.failureCount + 1, nowMs, nowMs, provider);
      return 'OPEN';
    }

    const nextFailures = current.failureCount + 1;
    if (nextFailures >= this.config.failureThreshold) {
      this.db
        .prepare(
          `UPDATE circuit_breakers
           SET state = 'OPEN', failure_count = ?, half_open_successes = 0, opened_at = ?, updated_at = ?
           WHERE provider = ?`
        )
        .run(nextFailures, nowMs, nowMs, provider);
      return 'OPEN';
    }

    this.db
      .prepare(`UPDATE circuit_breakers SET failure_count = ?, updated_at = ? WHERE provider = ?`)
      .run(nextFailures, nowMs, provider);
    return 'CLOSED';
  }
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`Timeout após ${timeoutMs}ms`) as Error & {
            code: string;
            statusCode: number;
            retryable: boolean;
          };
          err.code = 'ETIMEDOUT';
          err.statusCode = 504;
          err.retryable = true;
          reject(err);
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function executeWithResilience<T>(
  fn: () => Promise<T>,
  opts: {
    provider: PaymentProviderName;
    circuitBreaker: CircuitBreakerStore;
    timeoutMs: number;
    maxRetries: number;
    baseDelayMs: number;
    capDelayMs?: number;
    deadlineMs: number;
    retryBudget?: RetryBudget;
    randomFn?: () => number;
  }
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    const now = Date.now();
    const remaining = opts.deadlineMs - now;
    if (remaining <= 0) {
      throw new DeadlineExceededError(lastError);
    }

    if (!opts.circuitBreaker.canExecute(opts.provider, now)) {
      throw new CircuitOpenError(opts.provider);
    }

    try {
      const effectiveTimeout = Math.min(opts.timeoutMs, remaining);
      const res = await runWithTimeout(fn, effectiveTimeout);
      opts.circuitBreaker.recordSuccess(opts.provider);
      return res;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (!isRetryableError(lastError)) {
        throw lastError;
      }

      opts.circuitBreaker.recordFailure(opts.provider);

      if (attempt >= opts.maxRetries) {
        throw lastError;
      }

      if (opts.retryBudget && !opts.retryBudget.tryAcquire()) {
        throw new RetryBudgetExhaustedError(lastError);
      }

      const delayMs = computeFullJitterDelayMs(
        opts.baseDelayMs,
        attempt,
        opts.capDelayMs ?? 30000,
        opts.randomFn
      );
      const timeLeftAfterDelay = opts.deadlineMs - Date.now();
      if (delayMs >= timeLeftAfterDelay) {
        throw new DeadlineExceededError(lastError);
      }
      await sleepMs(delayMs);
    }
  }

  throw lastError ?? new Error('Falha inesperada em executeWithResilience');
}
