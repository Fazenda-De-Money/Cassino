import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { verifyLedgerInvariants } from '../src/core/ledger.js';
import { openDatabase } from '../src/db/client.js';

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
  throw new Error('Servidor loopback não respondeu em /health a tempo');
}

async function main(): Promise<void> {
  const tmpDir = mkdtempSync(join(tmpdir(), 'core-zero-k6-'));
  const dbPath = join(tmpDir, 'k6.sqlite');
  const port = 3091;
  const baseUrl = `http://127.0.0.1:${port}`;
  const webhookSecret = 'sim_only_k6_webhook_secret_2026';

  mkdirSync(resolve('reports'), { recursive: true });

  const serverProc = spawn('node', ['dist/server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      LEDGER_MODE: 'local_unit_only',
      HOST: '127.0.0.1',
      PORT: String(port),
      DB_PATH: dbPath,
      LOG_LEVEL: 'error',
      RATE_LIMIT_MAX: '50000',
      RATE_LIMIT_WINDOW_MS: '60000',
      AUTH_RATE_LIMIT_MAX: '50000',
      WEBHOOK_RATE_LIMIT_MAX: '50000',
      CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST: webhookSecret
    },
    stdio: ['ignore', 'ignore', 'inherit']
  });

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
        'reports/k6-summary.json',
        'load/k6/core-zero-load.js'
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
    assert.equal(k6Run.status, 0, `k6 falhou com exit code ${String(k6Run.status)}`);

    // Aguarda drenagem final dos jobs assíncronos do WebhookWorker
    await new Promise((r) => setTimeout(r, 800));
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
  }

  // Verifica invariantes contábeis pós-carga no SQLite
  const db = openDatabase(dbPath);
  try {
    const inv = verifyLedgerInvariants(db);
    assert.equal(inv.ok, true, `Invariantes violadas pós-carga: ${inv.violations.join('; ')}`);
    const counts = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM payment_operations) AS payment_ops,
           (SELECT COUNT(*) FROM webhook_events) AS webhook_events,
           (SELECT COUNT(*) FROM game_rounds) AS game_rounds,
           (SELECT COUNT(*) FROM risk_events) AS risk_events`
      )
      .get() as Record<string, number>;

    const postLoad = {
      ok: inv.ok,
      globalEntriesSum: inv.globalEntriesSum,
      accountsChecked: inv.accountsChecked,
      transactionsChecked: inv.transactionsChecked,
      counts: { ...counts }
    };
    writeFileSync(
      resolve('reports/k6-postload-invariants.json'),
      JSON.stringify(postLoad, null, 2),
      'utf8'
    );
    console.log('POST-LOAD INVARIANTS:', JSON.stringify(postLoad, null, 2));
  } finally {
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
