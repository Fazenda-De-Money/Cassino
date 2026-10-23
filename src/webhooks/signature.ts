import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SecretsManager, SecretScope } from '../security/secrets.js';
import type { PaymentProviderName } from '../payments/provider.js';

export function webhookScopeForProvider(provider: PaymentProviderName): SecretScope {
  switch (provider) {
    case 'mock':
      return 'webhook:mock';
    case 'synthetic_bank':
      return 'webhook:synthetic_bank';
    case 'webhook_test':
      return 'webhook:webhook_test';
  }
}

export function signWebhookPayload(params: {
  secrets: SecretsManager;
  provider: PaymentProviderName;
  rawBody: Buffer;
  timestampSec?: number;
}): string {
  const ts = params.timestampSec ?? Math.floor(Date.now() / 1000);
  const scope = webhookScopeForProvider(params.provider);
  const { kid, value } = params.secrets.getActiveKey(scope);
  const signedPayload = `${ts}.${params.rawBody.toString('utf8')}`;
  const v1 = createHmac('sha256', value).update(signedPayload, 'utf8').digest('hex');
  return `t=${ts},v1=${v1},kid=${kid}`;
}

export type SignatureVerificationResult =
  | { valid: true; timestampSec: number; kid: string }
  | { valid: false; errorCode: string; reason: string };

export function verifyWebhookSignature(params: {
  secrets: SecretsManager;
  provider: PaymentProviderName;
  rawBody: Buffer;
  signatureHeader: string | undefined;
  toleranceSec?: number;
  nowSec?: number;
}): SignatureVerificationResult {
  if (!params.signatureHeader || params.signatureHeader.trim().length === 0) {
    return {
      valid: false,
      errorCode: 'MISSING_SIGNATURE',
      reason: 'Header X-CoreZero-Signature ausente'
    };
  }

  const parsed = new Map<string, string>();
  for (const part of params.signatureHeader.split(',')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      parsed.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
  }

  const tRaw = parsed.get('t');
  const v1Raw = parsed.get('v1');
  const kid = parsed.get('kid') ?? 'v1';

  if (!tRaw || !v1Raw || !/^\d+$/.test(tRaw) || !/^[0-9a-fA-F]{64}$/.test(v1Raw)) {
    return {
      valid: false,
      errorCode: 'MALFORMED_SIGNATURE',
      reason: 'Formato inválido de X-CoreZero-Signature'
    };
  }

  const timestampSec = Number(tRaw);
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSec ?? 300;

  if (Math.abs(nowSec - timestampSec) > tolerance) {
    return {
      valid: false,
      errorCode: 'REPLAY_TIMESTAMP_OUT_OF_WINDOW',
      reason: `Timestamp fora da janela de ${tolerance}s`
    };
  }

  const scope = webhookScopeForProvider(params.provider);
  const keys = params.secrets.getVerifiableKeys(scope, kid);
  if (keys.length === 0) {
    return {
      valid: false,
      errorCode: 'UNKNOWN_OR_REVOKED_KID',
      reason: `Chave kid='${kid}' desconhecida ou revogada`
    };
  }

  const signedPayload = `${timestampSec}.${params.rawBody.toString('utf8')}`;
  const providedBuf = Buffer.from(v1Raw.toLowerCase(), 'hex');

  for (const key of keys) {
    const expectedHex = createHmac('sha256', key.value).update(signedPayload, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: true, timestampSec, kid: key.kid };
    }
  }

  return {
    valid: false,
    errorCode: 'INVALID_HMAC_SIGNATURE',
    reason: 'Assinatura HMAC-SHA256 não confere com o corpo bruto'
  };
}
