import { randomUUID } from 'node:crypto';
import type {
  PaymentProvider,
  ProviderCreateInput,
  ProviderOperationRecord
} from '../provider.js';
import { ProviderError } from '../provider.js';

export class SyntheticBankProvider implements PaymentProvider {
  readonly name = 'synthetic_bank' as const;
  readonly isSimulated = true as const;

  private readonly ledger = new Map<string, ProviderOperationRecord>();
  private readonly idempotencyMap = new Map<string, string>();
  private available = true;

  setAvailable(available: boolean): void {
    this.available = available;
  }

  async createPayment(input: ProviderCreateInput): Promise<ProviderOperationRecord> {
    if (!this.available || input.simulationMode === 'provider_unavailable') {
      throw new ProviderError('BANK_UNAVAILABLE', 503, true, 'Banco sintético offline na simulação');
    }

    const existingId = this.idempotencyMap.get(input.idempotencyKey);
    if (existingId) {
      const rec = this.ledger.get(existingId);
      if (rec) return { ...rec };
    }

    const providerTxId = `sbank_${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const record: ProviderOperationRecord = {
      provider: this.name,
      providerTxId,
      operationId: input.operationId,
      amountMinor: input.reportedAmountMinor ?? input.amountMinor,
      currency: 'FCT',
      state: input.simulationMode === 'permanent_failure' ? 'FAILED' : 'PENDING',
      failureReason: input.simulationMode === 'permanent_failure' ? 'synthetic_account_rejected' : undefined,
      updatedAt: now
    };

    this.ledger.set(providerTxId, record);
    this.idempotencyMap.set(input.idempotencyKey, providerTxId);
    return { ...record };
  }

  advanceToProcessing(providerTxId: string): ProviderOperationRecord {
    const found = this.ledger.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação bancária sintética '${providerTxId}' não existe`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      state: 'PROCESSING',
      updatedAt: new Date().toISOString()
    };
    this.ledger.set(providerTxId, updated);
    return { ...updated };
  }

  settleSyntheticTransfer(providerTxId: string, overrideAmountMinor?: number): ProviderOperationRecord {
    const found = this.ledger.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação bancária sintética '${providerTxId}' não existe`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      amountMinor: overrideAmountMinor ?? found.amountMinor,
      state: 'CONFIRMED',
      updatedAt: new Date().toISOString()
    };
    this.ledger.set(providerTxId, updated);
    return { ...updated };
  }

  async getOperationStatus(providerTxId: string): Promise<ProviderOperationRecord | null> {
    if (!this.available) {
      throw new ProviderError('BANK_UNAVAILABLE', 503, true, 'Banco sintético offline na simulação');
    }
    const found = this.ledger.get(providerTxId);
    return found ? { ...found } : null;
  }

  async listOperations(): Promise<ProviderOperationRecord[]> {
    return Array.from(this.ledger.values()).map((r) => ({ ...r }));
  }

  async reversePayment(providerTxId: string, reason: string): Promise<ProviderOperationRecord> {
    const found = this.ledger.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação '${providerTxId}' não existe`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      state: 'REVERSED',
      failureReason: reason,
      updatedAt: new Date().toISOString()
    };
    this.ledger.set(providerTxId, updated);
    return { ...updated };
  }
}
