import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow } from '../db/client.js';
import type { FinancialCoreClient } from '../payments/financial-core/contracts.js';
import type { AppConfig } from './config.js';
import type { WebhookWorker, WebhookWorkerStatus } from '../webhooks/worker.js';

export class RuntimeMetricsTracker {
  private readonly startedAtMs = Date.now();
  private totalRequests = 0;
  private totalErrors5xx = 0;
  private webhookRequests = 0;
  private readonly httpLatenciesMs: number[] = [];
  private readonly webhookLatenciesMs: number[] = [];
  private readonly windowSize = 512;

  recordHttpRequest(endpoint: string, statusCode: number, durationMs: number): void {
    this.totalRequests++;
    if (statusCode >= 500) {
      this.totalErrors5xx++;
    }
    pushBounded(this.httpLatenciesMs, durationMs, this.windowSize);
    if (endpoint.startsWith('/api/v1/webhooks/')) {
      this.webhookRequests++;
      pushBounded(this.webhookLatenciesMs, durationMs, this.windowSize);
    }
  }

  getSnapshot() {
    const mem = process.memoryUsage();
    return {
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
      totalRequests: this.totalRequests,
      totalErrors5xx: this.totalErrors5xx,
      webhookRequests: this.webhookRequests,
      httpP95Ms: percentile95(this.httpLatenciesMs),
      webhookP95Ms: percentile95(this.webhookLatenciesMs),
      memory: {
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2))
      }
    };
  }
}

export interface ReadinessSnapshot {
  status: 'ready' | 'unavailable';
  service: 'core-zero-payments';
  bindHost: string;
  bindPort: number;
  ledgerMode: 'financial_core' | 'local_unit_only';
  sqlite: 'up' | 'down';
  worker: WebhookWorkerStatus;
  financialCore: {
    configured: boolean;
    reachable: boolean;
    ready: boolean;
    postgres?: string;
    redis?: string;
    detail?: string;
  };
  lastReconciliation: {
    runId: string;
    completedAt: string;
    unexplainedDivergences: number;
    ledgerInvariantsOk: boolean;
  } | null;
}

export async function buildReadinessSnapshot(params: {
  db: SqliteDatabase;
  config: AppConfig;
  worker: WebhookWorker;
  financialCoreClient: FinancialCoreClient | null;
}): Promise<ReadinessSnapshot> {
  let sqliteStatus: 'up' | 'down' = 'down';
  let lastRecon: ReadinessSnapshot['lastReconciliation'] = null;

  try {
    const row = toPlainRow<{ ok: number }>(params.db.prepare('SELECT 1 AS ok').get());
    if (row?.ok === 1) {
      sqliteStatus = 'up';
    }
    const reconRow = toPlainRow<{
      id: string;
      completed_at: string;
      unexplained_divergences: number;
      ledger_invariants_ok: number;
    }>(
      params.db
        .prepare(
          `SELECT id, completed_at, unexplained_divergences, ledger_invariants_ok
           FROM reconciliation_runs ORDER BY completed_at DESC LIMIT 1`
        )
        .get()
    );
    if (reconRow) {
      lastRecon = {
        runId: reconRow.id,
        completedAt: reconRow.completed_at,
        unexplainedDivergences: Number(reconRow.unexplained_divergences),
        ledgerInvariantsOk: Boolean(reconRow.ledger_invariants_ok)
      };
    }
  } catch {
    sqliteStatus = 'down';
  }

  let financialCore: ReadinessSnapshot['financialCore'];
  if (params.config.ledgerMode === 'financial_core' && params.financialCoreClient) {
    const probe = await params.financialCoreClient.probeReadiness();
    financialCore = { configured: true, ...probe };
  } else {
    financialCore = {
      configured: false,
      reachable: false,
      ready: false,
      detail: 'Modo local_unit_only ativo'
    };
  }

  const ready =
    sqliteStatus === 'up' &&
    (params.config.ledgerMode === 'local_unit_only' || financialCore.ready);

  return {
    status: ready ? 'ready' : 'unavailable',
    service: 'core-zero-payments',
    bindHost: params.config.host,
    bindPort: params.config.port,
    ledgerMode: params.config.ledgerMode,
    sqlite: sqliteStatus,
    worker: params.worker.getStatus(),
    financialCore,
    lastReconciliation: lastRecon
  };
}

function pushBounded(arr: number[], value: number, limit: number): void {
  arr.push(value);
  if (arr.length > limit) {
    arr.shift();
  }
}

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return Number((sorted[idx] ?? 0).toFixed(2));
}
