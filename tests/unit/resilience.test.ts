import { describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/db/client.js';
import { ProviderError } from '../../src/payments/provider.js';
import {
  CircuitBreakerStore,
  CircuitOpenError,
  computeFullJitterDelayMs,
  DeadlineExceededError,
  executeWithResilience,
  RetryBudget,
  RetryBudgetExhaustedError
} from '../../src/payments/resilience.js';

describe('Resilience: Circuit Breaker, Full Jitter, Deadline & Retry Budget', () => {
  it('calcula backoff exponencial com full jitter dentro do teto', () => {
    expect(computeFullJitterDelayMs(100, 0, 1000, () => 0.5)).toBe(50);
    expect(computeFullJitterDelayMs(100, 2, 1000, () => 0.5)).toBe(200);
    expect(computeFullJitterDelayMs(100, 10, 500, () => 0.99)).toBe(495);
  });

  it('não retenta erros 4xx e abre/recupera circuit breaker persistido em SQLite', async () => {
    const db = openDatabase(':memory:');
    try {
      const cb = new CircuitBreakerStore(db, {
        failureThreshold: 2,
        openDurationMs: 40,
        halfOpenSuccessThreshold: 1
      });

      // Erro 400 não sofre retry nem abre circuito
      let calls = 0;
      await expect(
        executeWithResilience(
          async () => {
            calls++;
            throw new ProviderError('BAD_REQUEST', 400, false, 'inválido');
          },
          {
            provider: 'mock',
            circuitBreaker: cb,
            timeoutMs: 200,
            maxRetries: 3,
            baseDelayMs: 5,
            deadlineMs: Date.now() + 2000
          }
        )
      ).rejects.toThrow('inválido');
      expect(calls).toBe(1);
      expect(cb.getState('mock').state).toBe('CLOSED');

      // 2 falhas 503 abrem o circuito
      await expect(
        executeWithResilience(
          async () => {
            throw new ProviderError('DOWN', 503, true, 'fora do ar');
          },
          {
            provider: 'mock',
            circuitBreaker: cb,
            timeoutMs: 200,
            maxRetries: 1,
            baseDelayMs: 1,
            deadlineMs: Date.now() + 2000
          }
        )
      ).rejects.toThrow('fora do ar');
      expect(cb.getState('mock').state).toBe('OPEN');

      // Chamada com circuito aberto falha rápido sem invocar fn
      let invokedWhileOpen = false;
      await expect(
        executeWithResilience(
          async () => {
            invokedWhileOpen = true;
            return 'ok';
          },
          {
            provider: 'mock',
            circuitBreaker: cb,
            timeoutMs: 200,
            maxRetries: 1,
            baseDelayMs: 1,
            deadlineMs: Date.now() + 2000
          }
        )
      ).rejects.toBeInstanceOf(CircuitOpenError);
      expect(invokedWhileOpen).toBe(false);

      // Após cooldown entra em HALF_OPEN e fecha no sucesso
      await new Promise((r) => setTimeout(r, 55));
      const recovered = await executeWithResilience(async () => 'recuperado', {
        provider: 'mock',
        circuitBreaker: cb,
        timeoutMs: 200,
        maxRetries: 1,
        baseDelayMs: 1,
        deadlineMs: Date.now() + 2000
      });
      expect(recovered).toBe('recuperado');
      expect(cb.getState('mock').state).toBe('CLOSED');
    } finally {
      db.close();
    }
  });

  it('respeita deadline propagation e retry budget global', async () => {
    const db = openDatabase(':memory:');
    try {
      const cb = new CircuitBreakerStore(db, {
        failureThreshold: 10,
        openDurationMs: 5000,
        halfOpenSuccessThreshold: 1
      });

      await expect(
        executeWithResilience(async () => 'nunca', {
          provider: 'mock',
          circuitBreaker: cb,
          timeoutMs: 100,
          maxRetries: 2,
          baseDelayMs: 1,
          deadlineMs: Date.now() - 10
        })
      ).rejects.toBeInstanceOf(DeadlineExceededError);

      const budget = new RetryBudget(1, 60000);
      await expect(
        executeWithResilience(
          async () => {
            throw new ProviderError('ERR', 503, true, 'transiente');
          },
          {
            provider: 'mock',
            circuitBreaker: cb,
            timeoutMs: 100,
            maxRetries: 3,
            baseDelayMs: 1,
            deadlineMs: Date.now() + 2000,
            retryBudget: budget
          }
        )
      ).rejects.toBeInstanceOf(RetryBudgetExhaustedError);
    } finally {
      db.close();
    }
  });
});
