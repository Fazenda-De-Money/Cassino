import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { TerminalRepoConfig } from './config.js';

export interface NonDestructiveMergePairResult {
  leftTerminal: string;
  rightTerminal: string;
  leftRef: string;
  rightRef: string;
  mergeableCleanly: boolean;
  conflictingFiles: string[];
  rawSummary: string;
}

export interface SharedFileOverlapCategory {
  category:
    | 'gitignore'
    | 'agents_md'
    | 'shared_config'
    | 'openapi_contract'
    | 'lockfile'
    | 'central_script'
    | 'other';
  file: string;
  terminals: string[];
  resolutionPlan: string;
}

export function classifySharedOverlapFile(file: string): SharedFileOverlapCategory['category'] {
  if (file === '.gitignore' || file.endsWith('/.gitignore')) return 'gitignore';
  if (file === 'AGENTS.md' || file.endsWith('/AGENTS.md')) return 'agents_md';
  if (file.includes('openapi') && (file.endsWith('.yaml') || file.endsWith('.yml') || file.endsWith('.json'))) {
    return 'openapi_contract';
  }
  if (file.endsWith('pnpm-lock.yaml') || file.endsWith('go.sum') || file.endsWith('package-lock.json')) {
    return 'lockfile';
  }
  if (file.startsWith('scripts/')) return 'central_script';
  if (
    file === 'package.json' ||
    file === 'tsconfig.json' ||
    file === 'eslint.config.mjs' ||
    file === 'mise.toml' ||
    file === '.env.example'
  ) {
    return 'shared_config';
  }
  return 'other';
}

export function runNonDestructiveMergeTreePairs(
  monorepoTerminals: TerminalRepoConfig[]
): NonDestructiveMergePairResult[] {
  const withHeads: Array<{ terminal: string; ref: string; repoRoot: string }> = [];
  for (const t of monorepoTerminals) {
    if (t.repoName !== 'core-zero' || !existsSync(t.repoRoot)) continue;
    try {
      const sha = execFileSync('git', ['-C', t.repoRoot, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
        timeout: 2500
      }).trim();
      withHeads.push({ terminal: t.id, ref: sha, repoRoot: t.repoRoot });
    } catch {
      // ignore
    }
  }

  const results: NonDestructiveMergePairResult[] = [];
  for (let i = 0; i < withHeads.length; i++) {
    for (let j = i + 1; j < withHeads.length; j++) {
      const a = withHeads[i]!;
      const b = withHeads[j]!;
      try {
        const out = execFileSync(
          'git',
          ['-C', a.repoRoot, 'merge-tree', '--write-tree', '--name-only', a.ref, b.ref],
          { encoding: 'utf8', timeout: 8000 }
        ).trim();
        results.push({
          leftTerminal: a.terminal,
          rightTerminal: b.terminal,
          leftRef: a.ref.slice(0, 7),
          rightRef: b.ref.slice(0, 7),
          mergeableCleanly: true,
          conflictingFiles: [],
          rawSummary: out.split('\n')[0] ?? 'clean'
        });
      } catch (err) {
        const stdout =
          err && typeof err === 'object' && 'stdout' in err
            ? String((err as { stdout?: unknown }).stdout ?? '')
            : '';
        const lines = stdout.split('\n').map((l) => l.trim()).filter(Boolean);
        const conflicts: string[] = [];
        for (const l of lines) {
          const m = l.match(/^CONFLITO.*em\s+(.+)$/i) ?? l.match(/^CONFLICT.*in\s+(.+)$/i);
          if (m?.[1]) conflicts.push(m[1].trim());
        }
        if (conflicts.length === 0 && lines.length > 1) {
          for (const l of lines.slice(1)) {
            if (!l.startsWith('CONFL') && !l.startsWith('Mescl') && !l.startsWith('Auto-merging')) {
              conflicts.push(l);
            }
          }
        }
        results.push({
          leftTerminal: a.terminal,
          rightTerminal: b.terminal,
          leftRef: a.ref.slice(0, 7),
          rightRef: b.ref.slice(0, 7),
          mergeableCleanly: false,
          conflictingFiles: Array.from(new Set(conflicts)),
          rawSummary: lines.slice(-3).join(' | ') || 'conflict'
        });
      }
    }
  }
  return results;
}
