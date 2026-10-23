import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import { IdempotencyConflictError, InsufficientCreditsError, type LedgerService } from '../core/ledger.js';
import type { RiskEngine } from '../risk/engine.js';
import type {
  PaymentProvider,
  PaymentProviderName,
  ProviderOperationRecord,
  SimulationMode
} from './provider.js';
import { assertSimulatedProvider } from './provider.js';
import {
  CircuitBreakerStore,
  executeWithResilience,
  RetryBudget
} from './resilience.js';
import { assertValidTransition, type PaymentState } from './state-machine.js';

export interface PaymentOperationRecord {
  id: string;
  userId: string;
  provider: PaymentProviderName;
  providerTxId: string;
  idempotencyKey: string;
  expectedAmountMinor: number;
  currency: 'FCT';
  state: PaymentState;
  failureReason: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentStateHistoryItem {
  id: string;
  operationId: string;
  fromState: PaymentState | null;
  toState: PaymentState;
  reason: string;
  actor: string;
  correlationId: string;
  createdAt: string;
}

export class PaymentService {
  private readonly providers = new Map<PaymentProviderName, PaymentProvider>();
  readonly circuitBreaker: CircuitBreakerStore;
  private readonly retryBudget = new RetryBudget(200, 60000);

  constructor(
    private readonly db: SqliteDatabase,
    private readonly ledger: LedgerService,
    private readonly risk: RiskEngine,
    providers: PaymentProvider[],
    cbConfig?: { failureThreshold: number; openDurationMs: number; halfOpenSuccessThreshold: number }
  ) {
    for (const provider of providers) {
      assertSimulatedProvider(provider);
      this.providers.set(provider.name, provider);
    }
    this.circuitBreaker = new CircuitBreakerStore(db, cbConfig);
  }

  getProvider(name: PaymentProviderName): PaymentProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new Error(`Provedor simulado '${name}' não registrado`);
    }
    assertSimulatedProvider(provider);
    return provider;
  }

  listRegisteredProviders(): PaymentProvider[] {
    return Array.from(this.providers.values());
  }

  async createIntent(params: {
    userId: string;
    provider: PaymentProviderName;
    amountMinor: number;
    idempotencyKey: string;
    correlationId: string;
    simulationMode?: SimulationMode;
    delayMs?: number;
    failAttempts?: number;
    reportedAmountMinor?: number;
    timeoutMs?: number;
    maxRetries?: number;
    baseDelayMs?: number;
  }): Promise<PaymentOperationRecord> {
    if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error('amountMinor deve ser inteiro positivo');
    }

    const existing = toPlainRow<Record<string, unknown>>(
      this.db
        .prepare(`SELECT * FROM payment_operations WHERE idempotency_key = ?`)
        .get(params.idempotencyKey)
    );
    if (existing) {
      const mapped = this.mapOperationRow(existing);
      if (
        mapped.userId !== params.userId ||
        mapped.expectedAmountMinor !== params.amountMinor ||
        mapped.provider !== params.provider
      ) {
        this.risk.recordEvent({
          userId: params.userId,
          ruleCode: 'DUPLICATE_OPERATIONS',
          explanation: `Conflito cross-user ou de parâmetros na reutilização de idempotency_key='${params.idempotencyKey}'.`,
          evidence: { idempotencyKey: params.idempotencyKey, requestedProvider: params.provider }
        });
        throw new IdempotencyConflictError(
          'Chave de idempotência já associada a outra operação ou titular.'
        );
      }
      this.risk.recordEvent({
        userId: params.userId,
        ruleCode: 'DUPLICATE_OPERATIONS',
        explanation: `Reenvio de criação de intent com idempotency_key='${params.idempotencyKey}'.`,
        evidence: { operationId: mapped.id, idempotencyKey: params.idempotencyKey }
      });
      return mapped;
    }

    const provider = this.getProvider(params.provider);
    const operationId = `pay_${randomUUID()}`;
    const now = new Date().toISOString();

    withTransaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO payment_operations (
             id, user_id, provider, provider_tx_id, idempotency_key,
             expected_amount_minor, currency, state, failure_reason, version, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'FCT', 'CREATED', NULL, 1, ?, ?)`
        )
        .run(
          operationId,
          params.userId,
          params.provider,
          `pending_${operationId}`,
          params.idempotencyKey,
          params.amountMinor,
          now,
          now
        );

      this.appendHistory(operationId, null, 'CREATED', 'intent_created', params.userId, params.correlationId);
    });

    let providerResult: ProviderOperationRecord;
    try {
      providerResult = await executeWithResilience(
        () =>
          provider.createPayment({
            operationId,
            userId: params.userId,
            amountMinor: params.amountMinor,
            currency: 'FCT',
            idempotencyKey: params.idempotencyKey,
            simulationMode: params.simulationMode,
            delayMs: params.delayMs,
            failAttempts: params.failAttempts,
            reportedAmountMinor: params.reportedAmountMinor
          }),
        {
          provider: params.provider,
          circuitBreaker: this.circuitBreaker,
          timeoutMs: params.timeoutMs ?? 1500,
          maxRetries: params.maxRetries ?? 2,
          baseDelayMs: params.baseDelayMs ?? 15,
          deadlineMs: Date.now() + 8000,
          retryBudget: this.retryBudget
        }
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'provider_call_failed';
      this.transitionState({
        operationId,
        toState: 'FAILED',
        reason,
        actor: `provider:${params.provider}`,
        correlationId: params.correlationId
      });
      throw error;
    }

    withTransaction(this.db, () => {
      this.db
        .prepare(`UPDATE payment_operations SET provider_tx_id = ?, updated_at = ? WHERE id = ?`)
        .run(providerResult.providerTxId, new Date().toISOString(), operationId);

      if (providerResult.amountMinor !== params.amountMinor) {
        this.transitionState({
          operationId,
          toState: 'RECONCILIATION_REQUIRED',
          reason: `Divergência na criação: esperado=${params.amountMinor}, provedor=${providerResult.amountMinor}`,
          actor: `provider:${params.provider}`,
          correlationId: params.correlationId
        });
        this.risk.recordEvent({
          userId: params.userId,
          ruleCode: 'RECORD_INCONSISTENCY',
          explanation: 'Valor retornado pelo provedor simulado diverge do valor esperado na intenção.',
          evidence: {
            operationId,
            expectedAmountMinor: params.amountMinor,
            providerAmountMinor: providerResult.amountMinor
          }
        });
        return;
      }

      if (providerResult.state === 'CONFIRMED') {
        this.confirmAndCreditAtomic({
          operationId,
          reason: 'provider_immediate_confirmation',
          actor: `provider:${params.provider}`,
          correlationId: params.correlationId
        });
      } else if (providerResult.state !== 'CREATED') {
        this.transitionState({
          operationId,
          toState: providerResult.state,
          reason: providerResult.failureReason ?? `provider_initial_${providerResult.state.toLowerCase()}`,
          actor: `provider:${params.provider}`,
          correlationId: params.correlationId
        });
      }
    });

    return this.getOperation(operationId);
  }

  confirmAndCreditAtomic(params: {
    operationId: string;
    reason: string;
    actor: string;
    correlationId: string;
  }): PaymentOperationRecord {
    return withTransaction(this.db, () => {
      const op = this.getOperation(params.operationId);
      if (op.state === 'CONFIRMED') {
        // Garante idempotência mesmo em reexecução
        this.ledger.grantFictionalCredits({
          userId: op.userId,
          amountMinor: op.expectedAmountMinor,
          idempotencyKey: `payment:confirm:${op.id}`,
          referenceId: op.id,
          metadata: { provider: op.provider, providerTxId: op.providerTxId }
        });
        return op;
      }

      this.transitionState({
        operationId: op.id,
        toState: 'CONFIRMED',
        reason: params.reason,
        actor: params.actor,
        correlationId: params.correlationId
      });

      this.ledger.grantFictionalCredits({
        userId: op.userId,
        amountMinor: op.expectedAmountMinor,
        idempotencyKey: `payment:confirm:${op.id}`,
        referenceId: op.id,
        metadata: { provider: op.provider, providerTxId: op.providerTxId }
      });

      return this.getOperation(op.id);
    });
  }

  reverseAndDebitAtomic(params: {
    operationId: string;
    reason: string;
    actor: string;
    correlationId: string;
  }): PaymentOperationRecord {
    return withTransaction(this.db, () => {
      const op = this.getOperation(params.operationId);
      if (op.state === 'REVERSED') {
        return op;
      }
      try {
        this.ledger.reverseFictionalCredits({
          userId: op.userId,
          amountMinor: op.expectedAmountMinor,
          idempotencyKey: `payment:reverse:${op.id}`,
          referenceId: op.id,
          metadata: { provider: op.provider, reason: params.reason }
        });
        this.transitionState({
          operationId: op.id,
          toState: 'REVERSED',
          reason: params.reason,
          actor: params.actor,
          correlationId: params.correlationId
        });
      } catch (error) {
        if (error instanceof InsufficientCreditsError) {
          this.transitionState({
            operationId: op.id,
            toState: 'RECONCILIATION_REQUIRED',
            reason: 'Estorno recebido mas saldo disponível insuficiente para reversão automática',
            actor: params.actor,
            correlationId: params.correlationId
          });
          this.risk.recordEvent({
            userId: op.userId,
            ruleCode: 'RECORD_INCONSISTENCY',
            explanation: 'Reversão recebida após consumo parcial dos créditos fictícios; requer reconciliação.',
            evidence: { operationId: op.id, amountMinor: op.expectedAmountMinor }
          });
        } else {
          throw error;
        }
      }
      return this.getOperation(op.id);
    });
  }

  transitionState(params: {
    operationId: string;
    toState: PaymentState;
    reason: string;
    actor: string;
    correlationId: string;
  }): PaymentOperationRecord {
    return withTransaction(this.db, () => {
      const current = this.getOperation(params.operationId);
      assertValidTransition(current.state, params.toState);

      const now = new Date().toISOString();
      const failureReason =
        params.toState === 'FAILED' ||
        params.toState === 'REVERSED' ||
        params.toState === 'RECONCILIATION_REQUIRED'
          ? params.reason
          : current.failureReason;

      const updated = this.db
        .prepare(
          `UPDATE payment_operations
           SET state = ?, failure_reason = ?, version = version + 1, updated_at = ?
           WHERE id = ? AND version = ?`
        )
        .run(params.toState, failureReason, now, current.id, current.version);

      if (updated.changes !== 1) {
        throw new Error(`Conflito de concorrência otimista ao atualizar operação '${current.id}'`);
      }

      this.appendHistory(
        current.id,
        current.state,
        params.toState,
        params.reason,
        params.actor,
        params.correlationId
      );

      return this.getOperation(current.id);
    });
  }

  getOperation(operationId: string): PaymentOperationRecord {
    const row = toPlainRow<Record<string, unknown>>(
      this.db.prepare(`SELECT * FROM payment_operations WHERE id = ?`).get(operationId)
    );
    if (!row) {
      throw new Error(`Operação de pagamento '${operationId}' não encontrada`);
    }
    return this.mapOperationRow(row);
  }

  getOperationHistory(operationId: string): PaymentStateHistoryItem[] {
    const rows = toPlainRows<{
      id: string;
      operation_id: string;
      from_state: PaymentState | null;
      to_state: PaymentState;
      reason: string;
      actor: string;
      correlation_id: string;
      created_at: string;
    }>(
      this.db
        .prepare(`SELECT * FROM payment_state_history WHERE operation_id = ? ORDER BY rowid ASC`)
        .all(operationId)
    );
    return rows.map((r) => ({
      id: r.id,
      operationId: r.operation_id,
      fromState: r.from_state,
      toState: r.to_state,
      reason: r.reason,
      actor: r.actor,
      correlationId: r.correlation_id,
      createdAt: r.created_at
    }));
  }

  listOperations(userId?: string): PaymentOperationRecord[] {
    const rows = userId
      ? toPlainRows<Record<string, unknown>>(
          this.db
            .prepare(`SELECT * FROM payment_operations WHERE user_id = ? ORDER BY created_at DESC`)
            .all(userId)
        )
      : toPlainRows<Record<string, unknown>>(
          this.db.prepare(`SELECT * FROM payment_operations ORDER BY created_at DESC`).all()
        );
    return rows.map((r) => this.mapOperationRow(r));
  }

  private appendHistory(
    operationId: string,
    fromState: PaymentState | null,
    toState: PaymentState,
    reason: string,
    actor: string,
    correlationId: string
  ): void {
    this.db
      .prepare(
        `INSERT INTO payment_state_history (id, operation_id, from_state, to_state, reason, actor, correlation_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `psh_${randomUUID()}`,
        operationId,
        fromState,
        toState,
        reason,
        actor,
        correlationId,
        new Date().toISOString()
      );
  }

  private mapOperationRow(row: Record<string, unknown>): PaymentOperationRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      provider: row.provider as PaymentProviderName,
      providerTxId: String(row.provider_tx_id),
      idempotencyKey: String(row.idempotency_key),
      expectedAmountMinor: Number(row.expected_amount_minor),
      currency: 'FCT',
      state: row.state as PaymentState,
      failureReason: row.failure_reason ? String(row.failure_reason) : null,
      version: Number(row.version),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at)
    };
  }
}
