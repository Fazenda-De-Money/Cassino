import { describe, expect, it } from 'vitest';
import { resolveReleaseManagerConfig } from '../config.js';
import { captureConsistentSnapshot } from '../snapshot-engine.js';
import { buildGen2WorktreeInventory } from '../worktree-discovery.js';

describe('Inventário Git Gen-2 & Snapshots Consistentes (Missão 09D)', () => {
  it('separa repositórios distintos (77f32f7 vs b41235f), descobre worktrees e deduplica SHAs sem soma dupla', () => {
    const cfg = resolveReleaseManagerConfig();
    const inv = buildGen2WorktreeInventory(cfg);

    expect(inv.repositories).toHaveLength(2);
    const fcRepo = inv.repositories.find((r) => r.repoName === 'core-zero-financial-core');
    const czRepo = inv.repositories.find((r) => r.repoName === 'core-zero');
    expect(fcRepo).toBeDefined();
    expect(czRepo).toBeDefined();
    expect(fcRepo!.rootCommit).not.toBe(czRepo!.rootCommit);

    // Somatório bruto dos ranges excede ou iguala uniqueCommitsTotal devido a sobreposição entre worktrees
    const rawSumFc = fcRepo!.worktrees.reduce((a, w) => a + w.rangeCommitsCount, 0);
    expect(fcRepo!.uniqueCommitsTotal).toBeLessThanOrEqual(rawSumFc);
    expect(inv.totalUniqueCommitsGlobal).toBe(fcRepo!.uniqueCommitsTotal + czRepo!.uniqueCommitsTotal);
  });

  it('captura snapshot consistente das worktrees existentes no workspace local', async () => {
    const cfg = resolveReleaseManagerConfig();
    const snap = await captureConsistentSnapshot(cfg, { maxAttempts: 2, retryDelayMs: 10 });
    expect(snap.schemaVersion).toBe('2.0');
    expect(snap.entries.length).toBeGreaterThanOrEqual(4);
    const t4Entry = snap.entries.find((e) => e.terminal === 'T4');
    expect(t4Entry?.repository).toBe('core-zero');
    expect(t4Entry?.prsCount).toBeGreaterThanOrEqual(31);
  });

  it('detecta mudança concorrente de HEAD durante coleta, marca inconsistência e converge no retry', async () => {
    const cfg = resolveReleaseManagerConfig();
    let round = 0;
    const snap = await captureConsistentSnapshot(cfg, {
      maxAttempts: 3,
      retryDelayMs: 5,
      inspectOnce: () => {
        round++;
        return [
          {
            timestamp: new Date().toISOString(),
            repository: 'core-zero',
            worktree: '/tmp/wt-test',
            worktreeId: 't3-primary',
            terminal: 'T3',
            branch: 'feat/t03-test',
            headShaObserved: round === 1 ? 'aaaa111' : 'bbbb222',
            headShaAfterVerify: null,
            baseRef: 'main',
            workingTreeClean: true,
            dirtyFilesCount: 0,
            manifestPath: null,
            commitsCount: 10,
            prsCount: 2,
            consistent: true
          }
        ];
      },
      readAfterSha: () => 'bbbb222'
    });

    expect(round).toBe(2);
    expect(snap.attempt).toBe(2);
    expect(snap.consistent).toBe(true);
    expect(snap.driftedWorktrees).toHaveLength(0);
  });
});
