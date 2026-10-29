import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertManifestSecurity, loadServiceManifest } from '../../tools/local-control-plane/config/loader.js';
import { redactLogLine } from '../../tools/local-control-plane/commands/inspect.js';

describe('Security Regression: Control Plane Manifest Hygiene, Loopback & Redaction', () => {
  it('garante que services.manifest.json e env.template não possuem segredos nem binds públicos', () => {
    const loaded = loadServiceManifest();
    const raw = readFileSync(loaded.manifestPath, 'utf8');
    expect(() => assertManifestSecurity(raw, loaded.manifest)).not.toThrow();

    for (const svc of loaded.manifest.services) {
      expect(['127.0.0.1', 'localhost', '::1']).toContain(svc.host);
    }

    const templatePath = resolve(
      loaded.paths.paymentsDir,
      'tools/local-control-plane/config/env.template'
    );
    const tpl = readFileSync(templatePath, 'utf8');
    for (const key of [
      'FINANCIAL_CORE_API_KEY',
      'FINANCIAL_CORE_ADMIN_API_KEY',
      'CORE_ZERO_SESSION_PEPPER',
      'CORE_ZERO_ADMIN_STEPUP_SECRET',
      'CORE_ZERO_BACKUP_HMAC_SECRET'
    ]) {
      expect(tpl).toContain(`${key}=\n`);
    }
  });

  it('redige JWT HS256, Bearer e parâmetros de segredo em logs operacionais', () => {
    const fakeJwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiJ0ZXN0In0', 'dummysig123456'].join('.');
    const cleaned = redactLogLine(`token=${fakeJwt} api_key=mytestval123 Bearer abcdefghij123456`);
    expect(cleaned).not.toContain('dummysig123456');
    expect(cleaned).not.toContain('mytestval123');
    expect(cleaned).not.toContain('abcdefghij123456');
  });
});
