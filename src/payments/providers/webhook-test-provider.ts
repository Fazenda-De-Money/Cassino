import { randomUUID } from 'node:crypto';
import type { SecretsManager } from '../../security/secrets.js';
import { signWebhookPayload } from '../../webhooks/signature.js';
import { signStandardWebhook } from '../../webhooks/standard-webhooks.js';
import type {
  PaymentProvider,
  PaymentProviderName,
  ProviderCreateInput,
  ProviderOperationRecord
} from '../provider.js';
import { ProviderError } from '../provider.js';
import type { PaymentState } from '../state-machine.js';

export interface SimulatedWebhookEnvelope {
  provider: PaymentProviderName;
  eventId: string;
  signatureHeader: string;
  rawBody: Buffer;
}

export class WebhookTestProvider implements PaymentProvider {
  readonly name = 'webhook_test' as const;
  readonly isSimulated = true as const;

  private readonly ops = new Map<string, ProviderOperationRecord>();
  private readonly idempotencyMap = new Map<string, string>();
  private unavailable = false;

  constructor(private readonly secrets: SecretsManager) {}

  setUnavailable(unavailable: boolean): void {
    this.unavailable = unavailable;
  }

  async createPayment(input: ProviderCreateInput): Promise<ProviderOperationRecord> {
    if (this.unavailable || input.simulationMode === 'provider_unavailable') {
      throw new ProviderError('WEBHOOK_TEST_UNAVAILABLE', 503, true, 'WebhookTestProvider indisponível');
    }

    const existingId = this.idempotencyMap.get(input.idempotencyKey);
    if (existingId) {
      const rec = this.ops.get(existingId);
      if (rec) return { ...rec };
    }

    const providerTxId = `whtx_${randomUUID().slice(0, 12)}`;
    const record: ProviderOperationRecord = {
      provider: this.name,
      providerTxId,
      operationId: input.operationId,
      amountMinor: input.reportedAmountMinor ?? input.amountMinor,
      currency: 'FCT',
      state: 'PENDING',
      updatedAt: new Date().toISOString()
    };
    this.ops.set(providerTxId, record);
    this.idempotencyMap.set(input.idempotencyKey, providerTxId);
    return { ...record };
  }

  setRemoteState(providerTxId: string, state: PaymentState, amountMinor?: number): ProviderOperationRecord {
    const found = this.ops.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação '${providerTxId}' não encontrada`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      state,
      amountMinor: amountMinor ?? found.amountMinor,
      updatedAt: new Date().toISOString()
    };
    this.ops.set(providerTxId, updated);
    return { ...updated };
  }

  buildSignedEnvelope(params: {
    targetProvider?: PaymentProviderName;
    eventId?: string;
    eventType: 'payment.processing' | 'payment.confirmed' | 'payment.failed' | 'payment.reversed';
    operationId: string;
    providerTxId: string;
    amountMinor: number;
    currency?: 'FCT';
    timestampSec?: number;
    tamperSignature?: boolean;
    simulateTransientWorkerError?: boolean;
  }): SimulatedWebhookEnvelope {
    const provider = params.targetProvider ?? this.name;
    const eventId = params.eventId ?? `evt_${randomUUID()}`;
    const bodyObj = {
      eventId,
      eventType: params.eventType,
      operationId: params.operationId,
      providerTxId: params.providerTxId,
      amountMinor: params.amountMinor,
      currency: params.currency ?? 'FCT',
      occurredAt: new Date().toISOString(),
      simulateTransientError: params.simulateTransientWorkerError ?? false
    };
    const rawBody = Buffer.from(JSON.stringify(bodyObj), 'utf8');
    let signatureHeader = signWebhookPayload({
      secrets: this.secrets,
      provider,
      rawBody,
      timestampSec: params.timestampSec
    });

    if (params.tamperSignature) {
      signatureHeader = signatureHeader.replace(/v1=[0-9a-f]{4}/, 'v1=dead');
    }

    return {
      provider,
      eventId,
      signatureHeader,
      rawBody
    };
  }

  buildStandardWebhookEnvelope(params: {
    targetProvider?: PaymentProviderName;
    eventId?: string;
    webhookId?: string;
    eventType: 'payment.processing' | 'payment.confirmed' | 'payment.failed' | 'payment.reversed';
    operationId: string;
    providerTxId: string;
    amountMinor: number;
    currency?: 'FCT';
    timestampSec?: number;
    tamperSignature?: boolean;
  }): {
    provider: PaymentProviderName;
    eventId: string;
    webhookId: string;
    webhookTimestamp: string;
    webhookSignature: string;
    rawBody: Buffer;
  } {
    const provider = params.targetProvider ?? this.name;
    const eventId = params.eventId ?? `evt_${randomUUID()}`;
    const webhookId = params.webhookId ?? `msg_${eventId}`;
    const bodyObj = {
      eventId,
      eventType: params.eventType,
      operationId: params.operationId,
      providerTxId: params.providerTxId,
      amountMinor: params.amountMinor,
      currency: params.currency ?? 'FCT',
      occurredAt: new Date().toISOString(),
      simulateTransientError: false
    };
    const rawBody = Buffer.from(JSON.stringify(bodyObj), 'utf8');
    const signed = signStandardWebhook({
      secrets: this.secrets,
      provider,
      webhookId,
      rawBody,
      timestampSec: params.timestampSec
    });
    const webhookSignature = params.tamperSignature
      ? 'v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
      : (signed.webhookSignature ?? '');
    return {
      provider,
      eventId,
      webhookId,
      webhookTimestamp: signed.webhookTimestamp ?? '',
      webhookSignature,
      rawBody
    };
  }

  async getOperationStatus(providerTxId: string): Promise<ProviderOperationRecord | null> {
    if (this.unavailable) {
      throw new ProviderError('WEBHOOK_TEST_UNAVAILABLE', 503, true, 'WebhookTestProvider indisponível');
    }
    const found = this.ops.get(providerTxId);
    return found ? { ...found } : null;
  }

  async listOperations(): Promise<ProviderOperationRecord[]> {
    return Array.from(this.ops.values()).map((item) => ({ ...item }));
  }

  async reversePayment(providerTxId: string, reason: string): Promise<ProviderOperationRecord> {
    const found = this.ops.get(providerTxId);
    if (!found) {
      throw new ProviderError('NOT_FOUND', 404, false, `Transação '${providerTxId}' não encontrada`);
    }
    const updated: ProviderOperationRecord = {
      ...found,
      state: 'REVERSED',
      failureReason: reason,
      updatedAt: new Date().toISOString()
    };
    this.ops.set(providerTxId, updated);
    return { ...updated };
  }
}
