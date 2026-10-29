import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type CoreZeroContext } from '../../src/app.js';
import { loadConfig } from '../../src/security/config.js';
import { FinancialCoreMockServer } from '../helpers/financial-core-mock-server.js';
import { loadServiceManifest } from '../../tools/local-control-plane/config/loader.js';
import { runDoctorDiagnostics } from '../../tools/local-control-plane/validation/doctor.js';

describe('QA Platform System Smoke: Auth, RBAC, BOLA, Isolamento, Idempotência e Control Plane', () => {
  const mock = new FinancialCoreMockServer();
  let tmpDir: string;
  let ctx: CoreZeroContext;

  beforeAll(async () => {
    const fcUrl = await mock.start();
    tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-sys-smoke-'));
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DB_PATH: join(tmpDir, 'smoke.sqlite'),
      LOG_LEVEL: 'error',
      LEDGER_MODE: 'financial_core',
      FINANCIAL_CORE_BASE_URL: fcUrl,
      FINANCIAL_CORE_API_KEY: mock.clientKey,
      FINANCIAL_CORE_ADMIN_API_KEY: mock.adminKey,
      RATE_LIMIT_MAX: '500'
    });
    ctx = await buildApp({
      config,
      secretOverrides: {
        admin_stepup: 'sim_only_sys_stepup_2026',
        backup_hmac: 'sim_only_sys_backup_2026',
        'webhook:webhook_test': 'sim_only_sys_webhook_2026'
      }
    });
  });

  afterAll(async () => {
    await ctx.close();
    await mock.stop();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('valida /health, /ready, authz, BOLA, bloqueio client confirm e conflito de idempotência isolados', async () => {
    const healthRes = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().simulationOnly).toBe(true);

    const readyRes = await ctx.app.inject({ method: 'GET', url: '/ready' });
    expect(readyRes.statusCode).toBe(200);
    expect(readyRes.json().financialCore.ready).toBe(true);

    const regA = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'sys-a@corezero.local', password: 'StrongPassword!99' }
    });
    expect(regA.statusCode).toBe(201);

    const regB = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'sys-b@corezero.local', password: 'StrongPassword!99' }
    });
    expect(regB.statusCode).toBe(201);

    const loginA = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'sys-a@corezero.local', password: 'StrongPassword!99' }
    });
    const tokenA = loginA.json().token as string;

    const loginB = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'sys-b@corezero.local', password: 'StrongPassword!99' }
    });
    const tokenB = loginB.json().token as string;

    // Bloqueio RBAC player -> rota admin
    const adminCheck = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/runtime-status',
      headers: { authorization: `Bearer ${tokenA}` }
    });
    expect(adminCheck.statusCode).toBe(403);

    // Criação idempotente e conflito cross-user
    const intentRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        provider: 'mock',
        amountMinor: 1500,
        idempotencyKey: 'idem-sys-a-1',
        simulationMode: 'delayed_confirm'
      }
    });
    expect(intentRes.statusCode).toBe(201);
    const opId = intentRes.json().operation.id as string;

    // BOLA: usuário B não pode ler nem cancelar intent de A
    const bolaRead = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/payments/intents/${opId}`,
      headers: { authorization: `Bearer ${tokenB}` }
    });
    expect(bolaRead.statusCode).toBe(403);

    // Frontend nunca pode confirmar pagamento diretamente
    const clientConfirm = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/payments/intents/${opId}/confirm-client`,
      headers: { authorization: `Bearer ${tokenA}` }
    });
    expect(clientConfirm.statusCode).toBe(403);

    // Colisão de idempotência entre titulares distintos
    const crossUserConflict = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/payments/intents',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: {
        provider: 'mock',
        amountMinor: 1500,
        idempotencyKey: 'idem-sys-a-1'
      }
    });
    expect(crossUserConflict.statusCode).toBe(409);
  });

  it('executa diagnósticos do Control Plane sem erros de manifesto ou portas expostas', async () => {
    const loaded = loadServiceManifest();
    const report = await runDoctorDiagnostics(loaded);
    const manifestCheck = report.checks.find((c) => c.id === 'manifest-loopback-and-no-secrets');
    const portCheck = report.checks.find((c) => c.id === 'ports-loopback-only');
    expect(manifestCheck?.status).toBe('PASS');
    expect(portCheck?.status).toBe('PASS');
  });
});
