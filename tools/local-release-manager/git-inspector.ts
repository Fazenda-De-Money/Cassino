import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { TerminalRepoConfig } from './config.js';
import type { ParsedPendingPr } from './pr-parser.js';

export interface CommitStatEntry {
  sha: string;
  shortSha: string;
  subject: string;
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoName: string;
  additions: number;
  deletions: number;
  totalChangedLines: number;
  binaryFiles: string[];
  files: string[];
  patchId: string | null;
  exceeds400: boolean;
  exceeds500: boolean;
}

export interface EquivalentCommitPair {
  patchId: string;
  commits: Array<{ sha: string; shortSha: string; terminal: string; subject: string }>;
}

export interface ConflictMatrixEntry {
  file: string;
  terminals: string[];
  risk: 'HIGH' | 'MEDIUM' | 'LOW';
  reason: string;
}

function runGit(repoRoot: string, args: string[]): string {
  return execFileSync('git', ['-C', repoRoot, ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 15000
  }).trim();
}

export function getRootCommits(repoRoot: string): string[] {
  if (!existsSync(repoRoot)) return [];
  const out = runGit(repoRoot, ['rev-list', '--max-parents=0', 'HEAD']);
  return out ? out.split('\n').map((s) => s.trim()) : [];
}

export function getCurrentBranchHead(repoRoot: string): { branch: string; sha: string } | null {
  if (!existsSync(repoRoot)) return null;
  const branch = runGit(repoRoot, ['branch', '--show-current']);
  const sha = runGit(repoRoot, ['rev-parse', 'HEAD']);
  return { branch, sha };
}

function computePatchId(repoRoot: string, sha: string): string | null {
  try {
    const diff = execFileSync('git', ['-C', repoRoot, 'show', '--pretty=format:', sha], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024
    });
    if (!diff.trim()) return null;
    const pidOut = execFileSync('git', ['patch-id', '--stable'], {
      input: diff,
      encoding: 'utf8'
    }).trim();
    return pidOut.split(/\s+/)[0] || null;
  } catch {
    return null;
  }
}

export function collectTerminalCommits(
  term: TerminalRepoConfig,
  sinceSha?: string
): CommitStatEntry[] {
  if (!existsSync(term.repoRoot)) return [];
  const baseRef = sinceSha ?? term.defaultBaselineRef;
  let rangeArg = `${baseRef}..HEAD`;
  try {
    runGit(term.repoRoot, ['rev-parse', baseRef]);
  } catch {
    rangeArg = 'HEAD';
  }

  const logOut = runGit(term.repoRoot, ['log', '--reverse', '--format=%H|%h|%s', rangeArg]);
  if (!logOut) return [];

  const entries: CommitStatEntry[] = [];
  for (const line of logOut.split('\n')) {
    if (!line.trim()) continue;
    const [sha = '', shortSha = '', ...subjParts] = line.split('|');
    const subject = subjParts.join('|');
    const numstat = runGit(term.repoRoot, ['show', '--numstat', '--format=', sha]);
    let additions = 0;
    let deletions = 0;
    const binaryFiles: string[] = [];
    const files: string[] = [];
    for (const nsLine of numstat.split('\n')) {
      if (!nsLine.trim()) continue;
      const [a = '0', d = '0', f = ''] = nsLine.split('\t');
      if (f) files.push(f);
      if (a === '-' || d === '-') {
        if (f) binaryFiles.push(f);
      } else {
        additions += Number(a) || 0;
        deletions += Number(d) || 0;
      }
    }
    const totalChangedLines = additions + deletions;
    entries.push({
      sha,
      shortSha,
      subject,
      terminal: term.id,
      repoName: term.repoName,
      additions,
      deletions,
      totalChangedLines,
      binaryFiles,
      files,
      patchId: computePatchId(term.repoRoot, sha),
      exceeds400: totalChangedLines > 400,
      exceeds500: totalChangedLines > 500
    });
  }
  return entries;
}

export function listUniqueCommitsForPr(
  repoRoot: string,
  baseRef: string,
  headRef: string
): string[] {
  try {
    const out = runGit(repoRoot, ['rev-list', '--reverse', `${baseRef}..${headRef}`]);
    return out ? out.split('\n').filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function findEquivalentCommits(allCommits: CommitStatEntry[]): EquivalentCommitPair[] {
  const byPatch = new Map<string, CommitStatEntry[]>();
  for (const c of allCommits) {
    if (!c.patchId) continue;
    const arr = byPatch.get(c.patchId) ?? [];
    arr.push(c);
    byPatch.set(c.patchId, arr);
  }
  const pairs: EquivalentCommitPair[] = [];
  for (const [patchId, list] of byPatch.entries()) {
    const uniqueShas = new Set(list.map((x) => x.sha));
    if (uniqueShas.size > 1 || new Set(list.map((x) => x.terminal)).size > 1) {
      pairs.push({
        patchId,
        commits: list.map((x) => ({
          sha: x.sha,
          shortSha: x.shortSha,
          terminal: x.terminal,
          subject: x.subject
        }))
      });
    }
  }
  return pairs;
}

export function buildFileConflictMatrix(
  terminals: TerminalRepoConfig[]
): ConflictMatrixEntry[] {
  const monorepoTerminals = terminals.filter((t) => t.repoName === 'core-zero');
  const fileOwners = new Map<string, Set<string>>();

  for (const t of monorepoTerminals) {
    if (!existsSync(t.repoRoot)) continue;
    const out = runGit(t.repoRoot, ['diff', '--name-only', `${t.defaultBaselineRef}..HEAD`]);
    for (const file of out.split('\n').filter(Boolean)) {
      const set = fileOwners.get(file) ?? new Set<string>();
      set.add(t.id);
      fileOwners.set(file, set);
    }
  }

  const conflicts: ConflictMatrixEntry[] = [];
  for (const [file, owners] of fileOwners.entries()) {
    if (owners.size > 1) {
      const list = Array.from(owners).sort();
      const risk: ConflictMatrixEntry['risk'] =
        file === 'AGENTS.md' || file === '.gitignore' || file.endsWith('package.json')
          ? 'MEDIUM'
          : 'HIGH';
      conflicts.push({
        file,
        terminals: list,
        risk,
        reason:
          file === '.gitignore' || file === 'AGENTS.md'
            ? 'Arquivo compartilhado na raiz do monorepo editado por múltiplos terminais; mesclar aditivamente no merge final.'
            : 'Mesmo arquivo modificado em múltiplas worktrees do monorepo core-zero.'
      });
    }
  }
  return conflicts.sort((a, b) => a.file.localeCompare(b.file));
}

export function summarizeCommitOverlap(
  allCommits: CommitStatEntry[],
  prs: ParsedPendingPr[]
): {
  rawTotal: number;
  uniqueCommitCount: number;
  sharedCommits: Array<{ sha: string; terminals: string[] }>;
  prsWithHeadCount: number;
} {
  const bySha = new Map<string, Set<string>>();
  for (const c of allCommits) {
    const set = bySha.get(c.sha) ?? new Set<string>();
    set.add(c.terminal);
    bySha.set(c.sha, set);
  }
  const sharedCommits: Array<{ sha: string; terminals: string[] }> = [];
  for (const [sha, terms] of bySha.entries()) {
    if (terms.size > 1) sharedCommits.push({ sha, terminals: Array.from(terms).sort() });
  }
  return {
    rawTotal: allCommits.length,
    uniqueCommitCount: bySha.size,
    sharedCommits,
    prsWithHeadCount: prs.filter((p) => Boolean(p.headShaResolved || p.headShaDeclared)).length
  };
}
