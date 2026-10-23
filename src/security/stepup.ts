import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SecretsManager } from './secrets.js';

export const STEPUP_MAX_AGE_SEC = 60;

export function signAdminStepUp(params: {
  secrets: SecretsManager;
  userId: string;
  method: string;
  path: string;
  timestampSec?: number;
}): string {
  const ts = params.timestampSec ?? Math.floor(Date.now() / 1000);
  const { kid, value } = params.secrets.getActiveKey('admin_stepup');
  const payload = `${params.userId}:${params.method.toUpperCase()}:${params.path}:${ts}`;
  const sig = createHmac('sha256', value).update(payload, 'utf8').digest('hex');
  return `t=${ts},sig=${sig},kid=${kid}`;
}

export function verifyAdminStepUp(params: {
  secrets: SecretsManager;
  headerValue: string | undefined;
  userId: string;
  method: string;
  path: string;
  nowSec?: number;
  maxAgeSec?: number;
}): { valid: true } | { valid: false; reason: string } {
  if (!params.headerValue) {
    return { valid: false, reason: 'missing_stepup_header' };
  }

  const parts = new Map<string, string>();
  for (const segment of params.headerValue.split(',')) {
    const eq = segment.indexOf('=');
    if (eq > 0) {
      parts.set(segment.slice(0, eq).trim(), segment.slice(eq + 1).trim());
    }
  }

  const tRaw = parts.get('t');
  const sigHex = parts.get('sig');
  const kid = parts.get('kid');
  if (!tRaw || !sigHex || !/^\d+$/.test(tRaw) || !/^[0-9a-fA-F]{64}$/.test(sigHex)) {
    return { valid: false, reason: 'malformed_stepup_header' };
  }

  const ts = Number(tRaw);
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const maxAge = params.maxAgeSec ?? STEPUP_MAX_AGE_SEC;
  if (Math.abs(nowSec - ts) > maxAge) {
    return { valid: false, reason: 'expired_stepup_timestamp' };
  }

  const candidates = params.secrets.getVerifiableKeys('admin_stepup', kid);
  if (candidates.length === 0) {
    return { valid: false, reason: 'unknown_or_revoked_stepup_kid' };
  }

  const payload = `${params.userId}:${params.method.toUpperCase()}:${params.path}:${ts}`;
  const providedBuf = Buffer.from(sigHex.toLowerCase(), 'hex');

  for (const candidate of candidates) {
    const expectedHex = createHmac('sha256', candidate.value).update(payload, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'invalid_stepup_signature' };
}
