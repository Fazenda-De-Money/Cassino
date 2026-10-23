import type { PaymentState } from './state-machine.js';

export type PaymentProviderName = 'mock' | 'synthetic_bank' | 'webhook_test';

export type SimulationMode =
  | 'immediate_confirm'
  | 'delayed_confirm'
  | 'timeout'
  | 'temporary_failure'
  | 'permanent_failure'
  | 'provider_unavailable'
  | 'amount_mismatch'
  | 'manual';

export interface ProviderCreateInput {
  operationId: string;
  userId: string;
  amountMinor: number;
  currency: 'FCT';
  idempotencyKey: string;
  simulationMode?: SimulationMode;
  delayMs?: number;
  failAttempts?: number;
  reportedAmountMinor?: number;
}

export interface ProviderOperationRecord {
  provider: PaymentProviderName;
  providerTxId: string;
  operationId: string;
  amountMinor: number;
  currency: 'FCT';
  state: PaymentState;
  failureReason?: string;
  updatedAt: string;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  readonly isSimulated: true;
  createPayment(input: ProviderCreateInput): Promise<ProviderOperationRecord>;
  getOperationStatus(providerTxId: string): Promise<ProviderOperationRecord | null>;
  listOperations(): Promise<ProviderOperationRecord[]>;
  reversePayment(providerTxId: string, reason: string): Promise<ProviderOperationRecord>;
}

export class ProviderError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    public readonly retryable: boolean,
    message: string
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export function assertSimulatedProvider(provider: PaymentProvider): void {
  if (provider.isSimulated !== true) {
    throw new Error(`Provedor '${provider.name}' recusado: apenas provedores simulados são permitidos.`);
  }
}
