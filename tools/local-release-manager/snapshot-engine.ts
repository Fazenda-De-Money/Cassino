import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ReleaseManagerConfig } from './config.js';
import { discoverAllWorktreeTargets, inspectWorktreeTarget } from './worktree-discovery.js';

export interface WorktreeSnapshotEntry {
  timestamp: string;
  repository: 'core-zero-financial-core' | 'core-zero';
  worktree: string;
  worktreeId: string;
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  branch: string | null;
  headShaObserved: string | null;
  headShaAfterVerify: string | null;
  baseRef: string;
  workingTreeClean: boolean;
  dirtyFilesCount: number;
  manifestPath: string | null;
  commitsCount: number;
  prsCount: number;
  consistent: boolean;
}

export interface ConsistentReleaseSnapshot {
  schemaVersion: '2.0';
  capturedAt: string;
  attempt: number;
  consistent: boolean;
  driftedWorktrees: string[];
  entries: WorktreeSnapshotEntry[];
}

export async function captureConsistentSnapshot(
  cfg: ReleaseManagerConfig,
  opts?: {
    maxAttempts?: number;
    retryDelayMs?: number;
    inspectOnce?: () => WorktreeSnapshotEntry[];
    readAfterSha?: (worktreePath: string) => string | null;
  }
): Promise<ConsistentReleaseSnapshot> {
  const maxAttempts = opts?.maxAttempts ?? 3;
  const retryDelayMs = opts?.retryDelayMs ?? 150;
  const targets = discoverAllWorktreeTargets(cfg);

  const collectEntries = (): WorktreeSnapshotEntry[] => {
    if (opts?.inspectOnce) return opts.inspectOnce();
    const now = new Date().toISOString();
    return targets
      .map((t) => inspectWorktreeTarget(t))
      .filter((w) => w.exists)
      .map((w) => {
        const indexMd = resolve(w.pendingPrDir, 'INDEX.md');
        const manifestMd = resolve(w.pendingPrDir, 'MANIFEST.md');
        const manifestPath = existsSync(indexMd)
          ? indexMd
          : existsSync(manifestMd)
            ? manifestMd
            : null;
        return {
          timestamp: now,
          repository: w.repoName,
          worktree: w.worktreePath,
          worktreeId: w.id,
          terminal: w.terminal,
          branch: w.branch,
          headShaObserved: w.headSha,
          headShaAfterVerify: w.headSha,
          baseRef: w.baseRef,
          workingTreeClean: w.dirtyFilesCount === 0,
          dirtyFilesCount: w.dirtyFilesCount,
          manifestPath,
          commitsCount: w.rangeCommitsCount,
          prsCount: w.prFilesCount,
          consistent: true
        };
      });
  };

  let lastSnap: ConsistentReleaseSnapshot | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const entries = collectEntries();
    const driftedWorktrees: string[] = [];

    for (const entry of entries) {
      let afterSha: string | null;
      if (opts?.readAfterSha) {
        afterSha = opts.readAfterSha(entry.worktree);
      } else {
        const target = targets.find((t) => t.worktreePath === entry.worktree);
        afterSha = target ? inspectWorktreeTarget(target).headSha : entry.headShaObserved;
      }
      entry.headShaAfterVerify = afterSha;
      entry.consistent = entry.headShaObserved === afterSha;
      if (!entry.consistent) {
        driftedWorktrees.push(`${entry.worktreeId} (${entry.headShaObserved?.slice(0, 7)} -> ${afterSha?.slice(0, 7)})`);
      }
    }

    lastSnap = {
      schemaVersion: '2.0',
      capturedAt: new Date().toISOString(),
      attempt,
      consistent: driftedWorktrees.length === 0,
      driftedWorktrees,
      entries
    };
    if (lastSnap.consistent) return lastSnap;
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }
  }

  return lastSnap!;
}
