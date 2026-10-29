import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ReleaseManagerConfig } from './config.js';
import type { BundleAuditEntry } from './bundle-checker.js';

export type CommitLifecycleCategory =
  | 'baseline'
  | 'new'
  | 'unique'
  | 'shared'
  | 'uncatalogued_in_dev'
  | 'preserved_in_bundle'
  | 'patch_id_equivalent';

export interface DiscoveredWorktree {
  id: string;
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  role: 'primary' | 'wt-07c' | 'nextgen';
  repoName: 'core-zero-financial-core' | 'core-zero';
  worktreePath: string;
  exists: boolean;
  rootCommit: string | null;
  branch: string | null;
  headSha: string | null;
  baseRef: string;
  dirtyFilesCount: number;
  pendingPrDir: string;
  prFilesCount: number;
  rangeCommitsCount: number;
}

export interface DeduplicatedWorktreeInventory {
  generatedAt: string;
  repositories: Array<{
    repoName: 'core-zero-financial-core' | 'core-zero';
    rootCommit: string;
    worktrees: DiscoveredWorktree[];
    uniqueCommitsTotal: number;
    sharedCommitsAcrossWorktrees: number;
    categoriesByCommit: Record<string, CommitLifecycleCategory[]>;
    uncataloguedCommits: string[];
  }>;
  totalUniqueCommitsGlobal: number;
  totalUniquePrsAcrossWorktrees: number;
}

function runGitSafe(dir: string, args: string[]): string | null {
  if (!existsSync(dir)) return null;
  try {
    return execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 6000
    }).trim();
  } catch {
    return null;
  }
}

export function discoverAllWorktreeTargets(cfg: ReleaseManagerConfig): Array<{
  id: string;
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  role: 'primary' | 'wt-07c' | 'nextgen';
  repoName: 'core-zero-financial-core' | 'core-zero';
  worktreePath: string;
  baseRef: string;
  pendingPrSubdir: string;
}> {
  const t1 = cfg.terminals.find((t) => t.id === 'T1')!;
  const t2 = cfg.terminals.find((t) => t.id === 'T2')!;
  const t3 = cfg.terminals.find((t) => t.id === 'T3')!;
  const t4 = cfg.terminals.find((t) => t.id === 'T4')!;
  return [
    {
      id: 't1-primary',
      terminal: 'T1',
      role: 'primary',
      repoName: 'core-zero-financial-core',
      worktreePath: t1.repoRoot,
      baseRef: 'feat/mission-01-financial-core',
      pendingPrSubdir: 'docs/pending-prs/terminal-01'
    },
    {
      id: 't1-wt-07c',
      terminal: 'T1',
      role: 'wt-07c',
      repoName: 'core-zero-financial-core',
      worktreePath: resolve(cfg.devRoot, 'core-zero-financial-core-wt-07c'),
      baseRef: 'feat/mission-01-financial-core',
      pendingPrSubdir: 'docs/pending-prs/terminal-01'
    },
    {
      id: 't1-nextgen',
      terminal: 'T1',
      role: 'nextgen',
      repoName: 'core-zero-financial-core',
      worktreePath: resolve(cfg.devRoot, 'core-zero-t01-nextgen'),
      baseRef: 'feat/mission-01-financial-core',
      pendingPrSubdir: 'docs/pending-prs/terminal-01'
    },
    {
      id: 't2-primary',
      terminal: 'T2',
      role: 'primary',
      repoName: 'core-zero',
      worktreePath: t2.repoRoot,
      baseRef: 'main',
      pendingPrSubdir: 'docs/pending-prs/terminal-02'
    },
    {
      id: 't3-primary',
      terminal: 'T3',
      role: 'primary',
      repoName: 'core-zero',
      worktreePath: t3.repoRoot,
      baseRef: 'main',
      pendingPrSubdir: 'docs/pending-prs/terminal-03'
    },
    {
      id: 't4-primary',
      terminal: 'T4',
      role: 'primary',
      repoName: 'core-zero',
      worktreePath: t4.repoRoot,
      baseRef: 'main',
      pendingPrSubdir: 'docs/pending-prs/terminal-04'
    }
  ];
}

export function inspectWorktreeTarget(
  target: ReturnType<typeof discoverAllWorktreeTargets>[number]
): DiscoveredWorktree {
  const exists = existsSync(target.worktreePath);
  const pendingPrDir = resolve(target.worktreePath, target.pendingPrSubdir);
  const prFilesCount = existsSync(pendingPrDir)
    ? readdirSync(pendingPrDir).filter((f) => /^PR-T0\d-\d+\.md$/i.test(f)).length
    : 0;
  if (!exists) {
    return {
      id: target.id,
      terminal: target.terminal,
      role: target.role,
      repoName: target.repoName,
      worktreePath: target.worktreePath,
      exists: false,
      rootCommit: null,
      branch: null,
      headSha: null,
      baseRef: target.baseRef,
      dirtyFilesCount: 0,
      pendingPrDir,
      prFilesCount: 0,
      rangeCommitsCount: 0
    };
  }
  const rootCommit = runGitSafe(target.worktreePath, ['rev-list', '--max-parents=0', 'HEAD'])?.split('\n')[0] ?? null;
  const branch = runGitSafe(target.worktreePath, ['branch', '--show-current']);
  const headSha = runGitSafe(target.worktreePath, ['rev-parse', 'HEAD']);
  const st = runGitSafe(target.worktreePath, ['status', '--short']) ?? '';
  const dirtyFilesCount = st ? st.split('\n').filter(Boolean).length : 0;
  const revList = runGitSafe(target.worktreePath, ['rev-list', `${target.baseRef}..HEAD`]) ?? '';
  const rangeCommitsCount = revList ? revList.split('\n').filter(Boolean).length : 0;
  return {
    id: target.id,
    terminal: target.terminal,
    role: target.role,
    repoName: target.repoName,
    worktreePath: target.worktreePath,
    exists: true,
    rootCommit,
    branch,
    headSha,
    baseRef: target.baseRef,
    dirtyFilesCount,
    pendingPrDir,
    prFilesCount,
    rangeCommitsCount
  };
}

export function buildGen2WorktreeInventory(
  cfg: ReleaseManagerConfig,
  bundles: BundleAuditEntry[] = [],
  equivalentShas: Set<string> = new Set(),
  cataloguedCommitShas: Set<string> = new Set()
): DeduplicatedWorktreeInventory {
  const targets = discoverAllWorktreeTargets(cfg);
  const worktrees = targets.map(inspectWorktreeTarget).filter((w) => w.exists);

  const bundleHeadsBySha = new Set<string>();
  for (const b of bundles) {
    if (!b.verifyOk) continue;
    try {
      const shas = execFileSync('git', ['-C', b.repoRoot, 'rev-list', '--branches'], {
        encoding: 'utf8',
        timeout: 4000
      })
        .trim()
        .split('\n');
      for (const s of shas) {
        if (s && b.refs.some((r) => r.endsWith(`@${s.slice(0, 7)}`))) bundleHeadsBySha.add(s);
      }
    } catch {
      // ignore
    }
  }

  const repoNames = ['core-zero-financial-core', 'core-zero'] as const;
  const repositories: DeduplicatedWorktreeInventory['repositories'] = [];
  const allUniqueGlobal = new Set<string>();
  const uniquePrIds = new Set<string>();

  for (const wt of worktrees) {
    if (!existsSync(wt.pendingPrDir)) continue;
    for (const f of readdirSync(wt.pendingPrDir)) {
      const m = f.match(/^(PR-T0\d-\d+)\.md$/i);
      if (m?.[1]) uniquePrIds.add(`${wt.repoName}:${m[1]}`);
    }
  }

  for (const repoName of repoNames) {
    const repoWts = worktrees.filter((w) => w.repoName === repoName);
    const shaOwners = new Map<string, Set<string>>();
    const baseShas = new Set<string>();

    for (const wt of repoWts) {
      const baseSha = runGitSafe(wt.worktreePath, ['rev-parse', wt.baseRef]);
      if (baseSha) baseShas.add(baseSha);
      const commits = (runGitSafe(wt.worktreePath, ['rev-list', `${wt.baseRef}..HEAD`]) ?? '')
        .split('\n')
        .filter(Boolean);
      for (const sha of commits) {
        const set = shaOwners.get(sha) ?? new Set<string>();
        set.add(wt.id);
        shaOwners.set(sha, set);
        allUniqueGlobal.add(`${repoName}:${sha}`);
      }
    }

    const categoriesByCommit: Record<string, CommitLifecycleCategory[]> = {};
    const uncataloguedCommits: string[] = [];
    let sharedCount = 0;

    for (const [sha, owners] of shaOwners.entries()) {
      const cats: CommitLifecycleCategory[] = [];
      if (baseShas.has(sha)) cats.push('baseline');
      else cats.push('new');
      if (owners.size > 1) {
        cats.push('shared');
        sharedCount++;
      } else {
        cats.push('unique');
      }
      if (!cataloguedCommitShas.has(sha)) {
        cats.push('uncatalogued_in_dev');
        uncataloguedCommits.push(sha.slice(0, 7));
      }
      if (bundleHeadsBySha.has(sha)) cats.push('preserved_in_bundle');
      if (equivalentShas.has(sha)) cats.push('patch_id_equivalent');
      categoriesByCommit[sha] = cats;
    }

    repositories.push({
      repoName,
      rootCommit: repoWts[0]?.rootCommit ?? 'unknown',
      worktrees: repoWts,
      uniqueCommitsTotal: shaOwners.size,
      sharedCommitsAcrossWorktrees: sharedCount,
      categoriesByCommit,
      uncataloguedCommits
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    repositories,
    totalUniqueCommitsGlobal: allUniqueGlobal.size,
    totalUniquePrsAcrossWorktrees: uniquePrIds.size
  };
}
