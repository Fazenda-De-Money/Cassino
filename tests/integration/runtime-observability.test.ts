import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { signAdminStepUp } from '../../src/security/stepup.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';

describe('Integration: Runtime 127.0.0.1:8082, Readiness & Observabilidade', () => {
  const mock = new FinancialCoreMockServer();

  beforeAll(async () => {
    await mock.start();
  });

  afterAll(async () => {
    await mock.stop();
  });

  it('recusa exposição em 0.0.0.0 por padrão e usa porta padrão 8082', () => {
    const def = loadConfig({ NODE_ENV: 'development' });
    expect(def.host).toBe('127.0.0.1');
    expect(def.port).toBe(8082);
    expect(def.ledgerMode).toBe('financial_core');

    expect(() => loadConfig({ NODE_ENV: 'development', HOST: '0.0.0.0' })).toThrow(/loopback/i);
  });

  it('expõe /health, /ready honesto (200 up / 503 down), métricas e encerramento seguro', async () => {
    const cfg = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: ':memory:',
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: mock.baseUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey
    });
    const ctx = await buildApp({
      config: cfg,
      secretOverrides: { admin_stepup: 'sim_only_obs_stepup_secret_2026' }
    });
    try {
      ctx.webhookWorker.start(200);
      const admin = ctx.auth.register({
        email: 'obs-admin@corezero.local',
        password: 'StrongPassword!99',
        role: 'admin',
        allowPrivilegedBootstrap: true,
        correlationId: 'obs_adm'
      });
      const adminToken = ctx.auth.login({
        email: 'obs-admin@corezero.local',
        password: 'StrongPassword!99',
        ip: '127.0.0.1',
        userAgent: 'vitest',
        correlationId: 'obs_adm_l'
      }).token;

      const healthRes = await ctx.app.inject({ method: 'GET', url: '/health' });
      expect(healthRes.statusCode).toBe(200);
      expect(healthRes.json<{ simulationOnly: boolean; ledgerMode: string }>().simulationOnly).toBe(
        true
      );

      // Com Financial Core up -> /ready 200
      const readyUp = await ctx.app.inject({ method: 'GET', url: '/ready' });
      expect(readyUp.statusCode).toBe(200);
      const upJson = readyUp.json<{
        status: string;
        sqlite: string;
        worker: { running: boolean };
        financialCore: { ready: boolean };
      }>();
      expect(upJson.status).toBe('ready');
      expect(upJson.sqlite).toBe('up');
      expect(upJson.worker.running).toBe(true);
      expect(upJson.financialCore.ready).toBe(true);

      // Com Postgres do Financial Core indisponível -> /ready retorna 503 honesto
      mock.faults.readyPostgresDown = true;
      const readyDown = await ctx.app.inject({ method: 'GET', url: '/ready' });
      expect(readyDown.statusCode).toBe(503);
      expect(readyDown.json<{ status: string }>().status).toBe('unavailable');
      mock.faults.readyPostgresDown = false;

      // Endpoint administrativo /api/v1/admin/runtime-status exige admin + step-up
      const unauth = await ctx.app.inject({ method: 'GET', url: '/api/v1/admin/runtime-status' });
      expect(unauth.statusCode).toBe(401);

      const okStatus = await ctx.app.inject({
        method: 'GET',
        url: '/api/v1/admin/runtime-status',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: admin.id,
            method: 'GET',
            path: '/api/v1/admin/runtime-status'
          })
        }
      });
      expect(okStatus.statusCode).toBe(200);
      const stJson = okStatus.json<{ metrics: { totalRequests: number } }>();
      expect(stJson.metrics.totalRequests).toBeGreaterThanOrEqual(3);
    } finally {
      await ctx.close();
    }
  });
});
