import { describe, expect, it } from 'vitest';
import { buildBundleRecoveryMatrix, checkBundlesForTerminal } from '../bundle-checker.js';
import { resolveReleaseManagerConfig } from '../config.js';
import { classifySharedOverlapFile, runNonDestructiveMergeTreePairs } from '../merge-analyzer.js';
import type { HistoricalSecretGateStatus } from '../secret-classifier.js';

describe('Validação Avançada de Bundles & git merge-tree Não-Destrutivo (Missão 09D)', () => {
  it('audita bundles com mtime, commits faltantes, permissões e matriz de recuperação', () => {
    const cfg = resolveReleaseManagerConfig();
    const secMap = new Map<string, HistoricalSecretGateStatus>([
      ['T1', 'BLOCKED_HISTORICAL_SECRET'],
      ['T2', 'BLOCKED_HISTORICAL_SECRET'],
      ['T3', 'BLOCKED_HISTORICAL_SECRET'],
      ['T4', 'REVIEW_REQUIRED']
    ]);
    const allBundles = cfg.terminals.flatMap((t) => checkBundlesForTerminal(t, secMap));
    expect(allBundles.length).toBeGreaterThanOrEqual(4);
    for (const b of allBundles) {
      expect(b.verifyOk).toBe(true);
      expect(b.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(b.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    const matrix = buildBundleRecoveryMatrix(allBundles);
    expect(matrix).toHaveLength(4);
    expect(matrix.every((m) => m.latestBundlePath !== null)).toBe(true);
  });

  it('classifica arquivos compartilhados e simula merge-tree não destrutivo entre worktrees do monorepo core-zero', () => {
    expect(classifySharedOverlapFile('.gitignore')).toBe('gitignore');
    expect(classifySharedOverlapFile('AGENTS.md')).toBe('agents_md');
    expect(classifySharedOverlapFile('api/openapi.yaml')).toBe('openapi_contract');
    expect(classifySharedOverlapFile('pnpm-lock.yaml')).toBe('lockfile');
    expect(classifySharedOverlapFile('scripts/verify-invariants.ts')).toBe('central_script');

    const cfg = resolveReleaseManagerConfig();
    const pairs = runNonDestructiveMergeTreePairs(cfg.terminals);
    expect(pairs.length).toBeGreaterThanOrEqual(1);
    const t2t4 = pairs.find(
      (p) =>
        (p.leftTerminal === 'T2' && p.rightTerminal === 'T4') ||
        (p.leftTerminal === 'T4' && p.rightTerminal === 'T2')
    );
    expect(t2t4).toBeDefined();
    expect(t2t4!.mergeableCleanly).toBe(false);
    expect(t2t4!.conflictingFiles).toContain('AGENTS.md');
  });
});
