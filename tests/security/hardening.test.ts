import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';

describe('Security Hardening: Headers, CORS, Body Limit, Prototype Pollution, Rate Limit & Simulação', () => {
  it('recusa bind não-loopback por padrão', () => {
    expect(() => loadConfig({ HOST: '0.0.0.0' })).toThrow(/loopback/);
  });

  it('aplica security headers, bloqueia CORS externo, prototype pollution, payload > 64KiB e rate limit', async () => {
    const ctx = await buildApp({
      dbPath: ':memory:',
      config: loadConfig({
        HOST: '127.0.0.1',
        PORT: '0',
        RATE_LIMIT_MAX: '8',
        RATE_LIMIT_WINDOW_MS: '60000'
      })
    });
    const baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });

    try {
      // Nenhum provedor real ativo
      for (const provider of ctx.payments.listRegisteredProviders()) {
        expect(provider.isSimulated).toBe(true);
      }

      // Security headers em /health
      const healthRes = await fetch(`${baseUrl}/health`);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('cache-control')).toBe('no-store');
      expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(healthRes.headers.get('content-security-policy')).toContain("default-src 'none'");

      // CORS restritivo bloqueia origem não permitida
      const corsBlocked = await fetch(`${baseUrl}/health`, {
        headers: { origin: 'https://evil.example.com' }
      });
      expect(corsBlocked.status).toBe(403);

      // Prototype pollution bloqueada com 400 + evento no RiskEngine
      const protoRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"__proto__":{"role":"admin"},"email":"a@b.com","password":"x"}'
      });
      expect(protoRes.status).toBe(400);

      // Payload acima do limite de 64 KiB -> 413
      const oversized = JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(70_000) });
      const bigRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: oversized
      });
      expect(bigRes.status).toBe(413);

      // Rate limit -> 429 e registro em EXCESSIVE_REQUESTS
      let got429 = false;
      for (let i = 0; i < 12; i++) {
        const r = await fetch(`${baseUrl}/health`);
        if (r.status === 429) {
          got429 = true;
          break;
        }
      }
      expect(got429).toBe(true);
      const events = ctx.risk.listEvents(50);
      expect(events.some((e) => e.rule_code === 'EXCESSIVE_REQUESTS')).toBe(true);
    } finally {
      await ctx.close();
    }
  });
});
