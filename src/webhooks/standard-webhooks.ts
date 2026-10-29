import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SecretsManager } from '../security/secrets.js';
import type { PaymentProviderName } from '../payments/provider.js';
import {
  webhookScopeForProvider,
  type SignatureVerificationResult
} from './signature.js';

export const DEFAULT_MAX_WEBHOOK_PAYLOAD_BYTES = 65536;

export interface StandardWebhookHeaders {
  webhookId?: string;
  webhookTimestamp?: string;
  webhookSignature?: string;
}

export function decodeStandardWebhookSecret(secretValue: string): Buffer {
  if (secretValue.startsWith('whsec_')) {
    return Buffer.from(secretValue.slice(6), 'base64');
  }
  return Buffer.from(secretValue, 'utf8');
}

export function signStandardWebhook(params: {
  secrets: SecretsManager;
  provider: PaymentProviderName;
  webhookId: string;
  rawBody: Buffer;
  timestampSec?: number;
}): StandardWebhookHeaders & { kid: string } {
  const ts = params.timestampSec ?? Math.floor(Date.now() / 1000);
  const scope = webhookScopeForProvider(params.provider);
  const { kid, value } = params.secrets.getActiveKey(scope);
  const secretKey = decodeStandardWebhookSecret(value);
  const signedInput = `${params.webhookId}.${ts}.${params.rawBody.toString('utf8')}`;
  const macB64 = createHmac('sha256', secretKey).update(signedInput, 'utf8').digest('base64');
  return {
    webhookId: params.webhookId,
    webhookTimestamp: String(ts),
    webhookSignature: `v1,${macB64}`,
    kid
  };
}

function parseV1Signatures(header: string): Buffer[] {
  const out: Buffer[] = [];
  for (const token of header.trim().split(/\s+/)) {
    const commaIdx = token.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = token.slice(0, commaIdx).trim();
    const b64Part = token.slice(commaIdx + 1).trim();
    if (version !== 'v1' || !b64Part) continue;
    try {
      const buf = Buffer.from(b64Part, 'base64');
      if (buf.length === 32) out.push(buf);
    } catch {
      // ignora token malformado individualmente
    }
  }
  return out;
}

export function verifyStandardWebhook(params: {
  secrets: SecretsManager;
  provider: PaymentProviderName;
  rawBody: Buffer;
  headers: StandardWebhookHeaders;
  toleranceSec?: number;
  maxPayloadBytes?: number;
  nowSec?: number;
}): SignatureVerificationResult {
  const maxBytes = params.maxPayloadBytes ?? DEFAULT_MAX_WEBHOOK_PAYLOAD_BYTES;
  if (params.rawBody.byteLength > maxBytes) {
    return {
      valid: false,
      errorCode: 'PAYLOAD_TOO_LARGE',
      reason: `Payload excede o limite de ${maxBytes} bytes`
    };
  }

  const webhookId = params.headers.webhookId?.trim() ?? '';
  const tsRaw = params.headers.webhookTimestamp?.trim() ?? '';
  const sigHeader = params.headers.webhookSignature?.trim() ?? '';

  if (!webhookId || !tsRaw || !sigHeader) {
    return {
      valid: false,
      errorCode: 'MISSING_STANDARD_WEBHOOK_HEADERS',
      reason: 'Headers obrigatórios webhook-id, webhook-timestamp ou webhook-signature ausentes'
    };
  }

  if (!/^\d+$/.test(tsRaw)) {
    return {
      valid: false,
      errorCode: 'INVALID_WEBHOOK_TIMESTAMP',
      reason: 'Header webhook-timestamp inválido'
    };
  }

  const timestampSec = Number(tsRaw);
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSec ?? 300;
  if (Math.abs(nowSec - timestampSec) > tolerance) {
    return {
      valid: false,
      errorCode: 'REPLAY_TIMESTAMP_OUT_OF_WINDOW',
      reason: `Timestamp Standard Webhook fora da janela de ${tolerance}s`
    };
  }

  const candidateBuffers = parseV1Signatures(sigHeader);
  if (candidateBuffers.length === 0) {
    return {
      valid: false,
      errorCode: 'MALFORMED_STANDARD_SIGNATURE',
      reason: 'Nenhuma assinatura v1,<base64> válida presente em webhook-signature'
    };
  }

  const scope = webhookScopeForProvider(params.provider);
  const keys = params.secrets.getVerifiableKeys(scope);
  if (keys.length === 0) {
    return {
      valid: false,
      errorCode: 'UNKNOWN_OR_REVOKED_KID',
      reason: 'Nenhuma chave ativa ou em grace period disponível para o provedor'
    };
  }

  const signedInput = `${webhookId}.${timestampSec}.${params.rawBody.toString('utf8')}`;
  for (const key of keys) {
    const keyBuf = decodeStandardWebhookSecret(key.value);
    const expectedBuf = createHmac('sha256', keyBuf).update(signedInput, 'utf8').digest();
    for (const candidateBuf of candidateBuffers) {
      if (candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)) {
        return { valid: true, timestampSec, kid: key.kid };
      }
    }
  }

  return {
    valid: false,
    errorCode: 'INVALID_STANDARD_WEBHOOK_SIGNATURE',
    reason: 'Assinatura Standard Webhooks não confere com as chaves ativas/grace'
  };
}
