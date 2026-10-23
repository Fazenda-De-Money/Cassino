import { describe, expect, it } from 'vitest';
import { SecretsManager } from '../../src/security/secrets.js';
import { signWebhookPayload, verifyWebhookSignature } from '../../src/webhooks/signature.js';

describe('Webhook Signature, Replay & Secret Rotation', () => {
  it('valida assinatura HMAC sobre raw body e rejeita corpo adulterado', () => {
    const secrets = new SecretsManager();
    const rawBody = Buffer.from(JSON.stringify({ eventId: 'evt_1', amountMinor: 5000 }), 'utf8');
    const nowSec = 1_700_000_000;

    const header = signWebhookPayload({
      secrets,
      provider: 'webhook_test',
      rawBody,
      timestampSec: nowSec
    });

    const ok = verifyWebhookSignature({
      secrets,
      provider: 'webhook_test',
      rawBody,
      signatureHeader: header,
      nowSec: nowSec + 10
    });
    expect(ok).toEqual({ valid: true, timestampSec: nowSec, kid: 'v1' });

    const tamperedBody = Buffer.from(JSON.stringify({ eventId: 'evt_1', amountMinor: 999999 }), 'utf8');
    const bad = verifyWebhookSignature({
      secrets,
      provider: 'webhook_test',
      rawBody: tamperedBody,
      signatureHeader: header,
      nowSec: nowSec + 10
    });
    expect(bad.valid).toBe(false);
    if (!bad.valid) {
      expect(bad.errorCode).toBe('INVALID_HMAC_SIGNATURE');
    }
  });

  it('rejeita replay fora da janela temporal e suporta rotação ACTIVE -> GRACE -> REVOKED', () => {
    const secrets = new SecretsManager();
    const rawBody = Buffer.from('{"eventId":"evt_rot"}', 'utf8');
    const nowSec = 1_700_000_000;

    const v1Header = signWebhookPayload({
      secrets,
      provider: 'mock',
      rawBody,
      timestampSec: nowSec
    });

    const expired = verifyWebhookSignature({
      secrets,
      provider: 'mock',
      rawBody,
      signatureHeader: v1Header,
      nowSec: nowSec + 301,
      toleranceSec: 300
    });
    expect(expired.valid).toBe(false);
    if (!expired.valid) {
      expect(expired.errorCode).toBe('REPLAY_TIMESTAMP_OUT_OF_WINDOW');
    }

    // Rotaciona v1 -> GRACE e v2 -> ACTIVE
    secrets.rotateKey('webhook:mock', 'v2');

    // v1 ainda válida durante GRACE
    const graceCheck = verifyWebhookSignature({
      secrets,
      provider: 'mock',
      rawBody,
      signatureHeader: v1Header,
      nowSec: nowSec + 5
    });
    expect(graceCheck.valid).toBe(true);

    // v2 também válida
    const v2Header = signWebhookPayload({
      secrets,
      provider: 'mock',
      rawBody,
      timestampSec: nowSec + 5
    });
    const v2Check = verifyWebhookSignature({
      secrets,
      provider: 'mock',
      rawBody,
      signatureHeader: v2Header,
      nowSec: nowSec + 5
    });
    expect(v2Check).toEqual({ valid: true, timestampSec: nowSec + 5, kid: 'v2' });

    // Revogar v1 bloqueia assinaturas v1 imediatamente
    secrets.revokeKey('webhook:mock', 'v1');
    const revokedCheck = verifyWebhookSignature({
      secrets,
      provider: 'mock',
      rawBody,
      signatureHeader: v1Header,
      nowSec: nowSec + 5
    });
    expect(revokedCheck.valid).toBe(false);
    if (!revokedCheck.valid) {
      expect(revokedCheck.errorCode).toBe('UNKNOWN_OR_REVOKED_KID');
    }
  });
});
