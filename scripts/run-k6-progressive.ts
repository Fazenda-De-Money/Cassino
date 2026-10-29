import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openDatabase } from '../src/db/client.js';
import { LedgerService, verifyLedgerInvariants } from '../src/core/ledger.js';
import { HttpFinancialCoreAdapter } from '../src/payments/financial-core/adapter.js';
import { loadFinancialCoreConfig } from '../src/payments/financial-core/config.js';
import { MockPaymentProvider } from '../src/payments/providers/mock-provider.js';
import { SyntheticBankProvider } from '../src/payments/providers/synthetic-bank-provider.js';
import { WebhookTestProvider } from '../src/payments/providers/webhook-test-provider.js';
import { ReconciliationService } from '../src/payments/reconciliation.js';
import { PaymentService } from '../src/payments/service.js';
import { RiskEngine } from '../src/risk/engine.js';
import { SecretsManager } from '../src/security/secrets.js';
import { FinancialCoreMockServer } from '../tests/helpers/financial-core-mock-server.js';

interface ProgressiveRunReport {
  mode: 'local_unit_only' | 'financial_core_mock';
  port: number;
  k6Metrics: Record<string, unknown>;
  workerDrainMs: number;
  reconciliationDurationMs: number;
  reconciliationFindings: number;
  unexplainedDivergences: number;
  queueSnapshotAfterDrain: Record<string, number>;
  serverCpuUserMs: number;
  serverCpuSystemMs: number;
  ledgerInvariantsOk: boolean | null;
}

async function waitForHealth(baseUrl: string, timeoutMs = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return;
    } catch {
      // aguarda inicialização
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Servidor loopback em ${baseUrl} não respondeu`);
}

async function waitForWorkerDrain(dbPath: string, timeoutMs = 15000): Promise<number> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const db = openDatabase(dbPath);
    try {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS c FROM webhook_jobs WHERE status IN ('PENDING', 'PROCESSING', 'RETRYING')`
        )
        .get() as { c: number };
      if (Number(row.c) === 0) {
        return Date.now() - start;
      }
    } finally {
      db.close();
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return Date.now() - start;
}

async function runStage(
  mode: 'local_unit_only' | 'financial_core_mock',
  port: number,
  mockServer?: FinancialCoreMockServer
): Promise<ProgressiveRunReport> {
  const tmpDir = mkdtempSync(join(tmpdir(), `core-zero-prog-${mode}-`));
  const dbPath = join(tmpDir, 'prog.sqlite');
  const summaryPath = resolve(`reports/k6-progressive-${mode}.json`);
  const baseUrl = `http://127.0.0.1:${port}`;
  const webhookSecret = 'sim_only_k6_prog_secret_2026';

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: 'development',
    LEDGER_MODE: mode === 'financial_core_mock' ? 'financial_core' : 'local_unit_only',
    HOST: '127.0.0.1',
    PORT: String(port),
    DB_PATH: dbPath,
    LOG_LEVEL: 'error',
    RATE_LIMIT_MAX: '100000',
    RATE_LIMIT_WINDOW_MS: '60000',
    AUTH_RATE_LIMIT_MAX: '100000',
    WEBHOOK_RATE_LIMIT_MAX: '100000',
    CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: webhookSecret
  };

  if (mode === 'financial_core_mock' && mockServer) {
    env.FINANCIAL_CORE_BASE_URL = mockServer.baseUrl;
    env.FINANCIAL_CORE_API_KEY = mockServer.clientKey;
    env.FINANCIAL_CORE_ADMIN_API_KEY = mockServer.adminKey;
    env.FINANCIAL_CORE_TIMEOUT_MS = '2500';
    env.FINANCIAL_CORE_MAX_RETRIES = '1';
  }

  const cpuBefore = process.cpuUsage();
  const serverProc = spawn('node', ['dist/server.js'], {
    env,
    stdio: ['ignore', 'ignore', 'inherit']
  });

  let workerDrainMs = 0;
  try {
    await waitForHealth(baseUrl);

    const k6Run = spawnSync(
      'mise',
      [
        'exec',
        'k6@latest',
        '--',
        'k6',
        'run',
        '--summary-export',
        summaryPath,
        'load/k6/core-zero-progressive.js'
      ],
      {
        env: {
          ...process.env,
          CORE_ZERO_BASE_URL: baseUrl,
          CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: webhookSecret
        },
        encoding: 'utf8'
      }
    );
    if (k6Run.stdout) process.stdout.write(k6Run.stdout);
    if (k6Run.stderr) process.stderr.write(k6Run.stderr);
    assert.equal(k6Run.status, 0, `k6 progressivo (${mode}) falhou: ${String(k6Run.status)}`);

    workerDrainMs = await waitForWorkerDrain(dbPath);
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }

  const cpuDiff = process.cpuUsage(cpuBefore);
  const k6Summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as {
    metrics: Record<string, unknown>;
  };

  const db = openDatabase(dbPath);
  try {
    const queueRow = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM payment_operations) AS payment_ops,
           (SELECT COUNT(*) FROM webhook_jobs WHERE status = 'DONE') AS jobs_done,
           (SELECT COUNT(*) FROM webhook_jobs WHERE status IN ('PENDING','PROCESSING','RETRYING')) AS jobs_pending,
           (SELECT COUNT(*) FROM webhook_jobs WHERE status = 'DEAD_LETTERED') AS jobs_dlq`
      )
      .get() as Record<string, number>;

    const secrets = new SecretsManager({ db });
    const risk = new RiskEngine(db);
    const ledger = new LedgerService(db);
    const fcClient =
      mode === 'financial_core_mock' && mockServer
        ? new HttpFinancialCoreAdapter(
            loadFinancialCoreConfig({
              FINANCIAL_CORE_BASE_URL: mockServer.baseUrl,
              FINANCIAL_CORE_API_KEY: mockServer.clientKey,
              FINANCIAL_CORE_ADMIN_API_KEY: mockServer.adminKey
            })
          )
        : null;
    const payments = new PaymentService(
      db,
      ledger,
      risk,
      [new MockPaymentProvider(), new SyntheticBankProvider(), new WebhookTestProvider(secrets)],
      {
        ledgerMode: mode === 'financial_core_mock' ? 'financial_core' : 'local_unit_only',
        financialCoreClient: fcClient
      }
    );
    const recon = new ReconciliationService(db, payments, risk);
    const reconStart = Date.now();
    const reconReport = await recon.run(`prog_${mode}`);
    const reconciliationDurationMs = Date.now() - reconStart;

    const inv = mode === 'local_unit_only' ? verifyLedgerInvariants(db).ok : null;

    return {
      mode,
      port,
      k6Metrics: k6Summary.metrics,
      workerDrainMs,
      reconciliationDurationMs,
      reconciliationFindings: reconReport.findingsCount,
      unexplainedDivergences: reconReport.unexplainedDivergences,
      queueSnapshotAfterDrain: { ...queueRow },
      serverCpuUserMs: Number((cpuDiff.user / 1000).toFixed(2)),
      serverCpuSystemMs: Number((cpuDiff.system / 1000).toFixed(2)),
      ledgerInvariantsOk: inv
    };
  } finally {
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  mkdirSync(resolve('reports'), { recursive: true });
  const results: ProgressiveRunReport[] = [];

  results.push(await runStage('local_unit_only', 3092));

  const mockServer = new FinancialCoreMockServer();
  await mockServer.start();
  try {
    results.push(await runStage('financial_core_mock', 3093, mockServer));
  } finally {
    await mockServer.stop();
  }

  writeFileSync(
    resolve('reports/k6-progressive-report.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log('PROGRESSIVE BENCHMARK SUMMARY:', JSON.stringify(results.map((r) => ({
    mode: r.mode,
    workerDrainMs: r.workerDrainMs,
    reconciliationDurationMs: r.reconciliationDurationMs,
    queueSnapshotAfterDrain: r.queueSnapshotAfterDrain,
    unexplainedDivergences: r.unexplainedDivergences,
    ledgerInvariantsOk: r.ledgerInvariantsOk
  })), null, 2));
}

void main();
