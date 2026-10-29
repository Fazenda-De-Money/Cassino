import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { LoadedManifest } from '../config/loader.js';

export type QaExecutionMode = 'isolated_mock' | 'live_read_only' | 'live_financial_core';

export interface QaSuiteSpec {
  id: string;
  targets: string[];
  executionMode: QaExecutionMode;
  env?: Record<string, string>;
}

export interface QaSuiteOutcome {
  id: string;
  executionMode: QaExecutionMode;
  ok: boolean;
  exitCode: number;
  durationMs: number;
  targets: string[];
}

export const QA_SUITES: Record<string, QaSuiteSpec> = {
  smoke: {
    id: 'smoke',
    targets: ['tests/system/system-smoke.test.ts', 'tools/local-control-plane/tests'],
    executionMode: 'isolated_mock'
  },
  contracts: {
    id: 'contracts',
    targets: ['tests/contracts'],
    executionMode: 'isolated_mock'
  },
  recovery: {
    id: 'recovery',
    targets: ['tests/recovery', 'tests/integration/webhook-worker-recovery.test.ts'],
    executionMode: 'isolated_mock'
  },
  security: {
    id: 'security',
    targets: ['tests/security'],
    executionMode: 'isolated_mock'
  },
  chaos: {
    id: 'chaos',
    targets: ['tests/chaos'],
    executionMode: 'isolated_mock'
  },
  'live-financial': {
    id: 'live-financial',
    targets: ['tests/system/live-financial-core.test.ts'],
    executionMode: 'live_financial_core',
    env: { LIVE_FINANCIAL_CORE_TESTS: '1' }
  }
};

export function runQaSuites(loaded: LoadedManifest, suiteArg: string): {
  ok: boolean;
  generatedAt: string;
  results: QaSuiteOutcome[];
  reportPath: string;
} {
  const keys =
    suiteArg === 'all'
      ? ['smoke', 'contracts', 'recovery', 'security', 'chaos']
      : QA_SUITES[suiteArg]
        ? [suiteArg]
        : ['smoke'];

  const results: QaSuiteOutcome[] = [];
  for (const key of keys) {
    const spec = QA_SUITES[key]!;
    const start = performance.now();
    const res = spawnSync('pnpm', ['exec', 'vitest', 'run', ...spec.targets], {
      cwd: loaded.paths.paymentsDir,
      encoding: 'utf8',
      env: { ...process.env, ...(spec.env ?? {}) }
    });
    results.push({
      id: spec.id,
      executionMode: spec.executionMode,
      ok: res.status === 0,
      exitCode: res.status ?? 1,
      durationMs: Math.round(performance.now() - start),
      targets: spec.targets
    });
  }

  mkdirSync(loaded.paths.stateDir, { recursive: true, mode: 0o700 });
  const report = {
    generatedAt: new Date().toISOString(),
    ok: results.every((r) => r.ok),
    results
  };
  writeFileSync(loaded.paths.qaReportFile, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600
  });
  return { ...report, reportPath: loaded.paths.qaReportFile };
}
