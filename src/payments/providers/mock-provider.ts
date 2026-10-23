import { randomUUID } from 'node:crypto';
import type {
  PaymentProvider,
  ProviderCreateInput,
  ProviderOperationRecord
} from '../provider.js';
import { ProviderError } from '../provider.js';
import type { PaymentState } from '../state-machine.js';

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;
  readonly isSimulated = true as const;

  private readonly byTxId = new Map<string, ProviderOperationRecord>();
  private readonly byIdempotencyKey = new Map<string, string>();
  private readonly attemptCounters = new Map<string, number>();
  private forceUnavailable = false;

  setUnavailable(unavailable: boolean): void {
    this.forceUnavailable = unavailable;
  }

  seedOperation(record: ProviderOperationRecord): void {
    this.byTxId.set(record.providerTxId, { ...record });
  }

  async createPayment(input: ProviderCreateInput): Promise<ProviderOperationRecord> {
    if (this.forceUnavailable || input.simulationMode === 'provider_unavailable') {
      throw new ProviderError('PROVIDER_UNAVAILABLE', 503, true, 'Provedor simulado temporariamente indisponível');
    }

    const existingTxId = this.byIdempotencyKey.get(input.idempotencyKey);
    if (existingTxId) {
      const existing = this.byTxId.get(existingTxId);
      if (existing) {
        return { ...existing };
      }
    }

    const mode = input.simulationMode ?? 'immediate_confirm';
    const currentAttempts = (this.attemptCounters.get(input.idempotencyKey) ?? 0) + 1;
    this.attemptCounters.set(input.idempotencyKey, currentAttempts);

    if (mode === 'timeout') {
      const delay = input.delayMs ?? 200;
      await new Promise((resolve) => setTimeout(resolve, delay));
      throw new ProviderError('ETIMEDOUT', 504, true, 'Timeout simulado no provedor mock');
    }

    if (mode === 'temporary_failure') {
      const failLimit = input.failAttempts ?? 1;
      if (currentAttempts <= failLimit) {
        throw new ProviderError(
          'TRANSIENT_GATEWAY_ERROR',
          503,
          true,
          `Falha temporária simulada (${currentAttempts}/${failLimit})`
        );
      }
    }

    const now = new Date().toISOString();
    const providerTxId = `mock_tx_${randomUUID().slice(0, 12)}`;
    let state: PaymentState = 'CONFIRMED';
    let failureReason: string | undefined;

    if (mode === 'delayed_confirm' || mode === 'manual') {
      state = 'PENDING';
    } else if (mode === 'permanent_failure') {
      state = 'FAILED';
      failureReason = 'simulated_permanent_decline';
    }

    const reportedAmount =
      mode === 'amount_mismatch'
        ? (input.reportedAmountMinor ?? input.amountMinor + 500)
        : input.amountMinor;

    const record: ProviderOperationRecord = {
      provider: this.name,
      providerTxId,
      operationId: input.operationId,
      amountMinor: reportedAmount,
      currency: 'FCT',
      state,
      failureReason,
      updatedAt: now
    };

    this.byTxId.set(providerTxId, record);
    this.byIdempotencyKey.set(input.idempotencyKey, providerTxId);
    return { ...record };
  }

  async getOperationStatus(providerTxId: string): Promise<ProviderOperationRecord | null> {
    if (this.forceUnavailable) {
      throw new ProviderError('PROVIDER_UNAVAILABLE', 503, true, 'Provedor simulado temporariamente indisponível');
    }
    const found = this.byTxId.get(providerTxId);
    return found ? { ...found } : null;
  }

  async listOperations(): Promise<ProviderOperationRecord[]> {
    return Array.from(this.byTxId.values()).map((item) => ({ ...item }));
  }

  async reversePayment(providerTxId: string, reason: string): Promise<ProviderOperationRecord> {
    const found = this.byTxId.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação '${providerTxId}' não encontrada no mock`);
    }
    if (found.state !== 'CONFIRMED') {
      throw new ProviderError('INVALID_REVERSAL', 400, false, `Estado '${found.state}' não permite reversão`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      state: 'REVERSED',
      failureReason: reason,
      updatedAt: new Date().toISOString()
    };
    this.byTxId.set(providerTxId, updated);
    return { ...updated };
  }
}
