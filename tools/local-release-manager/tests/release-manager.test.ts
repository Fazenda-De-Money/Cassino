import { describe, expect, it } from 'vitest';
import { checkBundlesForTerminal } from '../bundle-checker.js';
import { resolveReleaseManagerConfig } from '../config.js';
import {
  buildFileConflictMatrix,
  findEquivalentCommits,
  getRootCommits
} from '../git-inspector.js';
import { formatJsonLinesCompact } from '../graph-reporter.js';
import { parsePendingPrMarkdown } from '../pr-parser.js';
import { auditTerminalSecrets } from '../secret-auditor.js';

describe('Local Release Manager: Inventário, Bundles, Conflitos e Auditoria de Segredos', () => {
  it('detecta divergência de root commits entre core-zero e core-zero-financial-core', () => {
    const cfg = resolveReleaseManagerConfig();
    const t1 = cfg.terminals.find((t) => t.id === 'T1')!;
    const t4 = cfg.terminals.find((t) => t.id === 'T4')!;
    const t1Roots = getRootCommits(t1.repoRoot);
    const t4Roots = getRootCommits(t4.repoRoot);

    expect(t1Roots.length).toBeGreaterThan(0);
    expect(t4Roots.length).toBeGreaterThan(0);
    expect(t1Roots[0]).not.toBe(t4Roots[0]);
  });

  it('valida parser multi-formato de PRs (T1..T4), bundles T4 e matriz de conflitos', () => {
    const cfg = resolveReleaseManagerConfig();
    const t4 = cfg.terminals.find((t) => t.id === 'T4')!;
    const pr1 = parsePendingPrMarkdown(`${t4.pendingPrDir}/PR-T04-001.md`, t4);
    expect(pr1.id).toBe('PR-T04-001');
    expect(pr1.baseBranch).toBe('main');
    expect(pr1.headBranch).toBe('feat/t04-01-mission04-foundation');
    expect(pr1.branchMissing).toBe(false);

    const bundles = checkBundlesForTerminal(t4);
    expect(bundles.length).toBeGreaterThanOrEqual(1);
    expect(bundles.some((b) => b.verifyOk)).toBe(true);

    const conflicts = buildFileConflictMatrix(cfg.terminals);
    expect(conflicts.some((c) => c.file === 'AGENTS.md')).toBe(true);
  });

  it('identifica commits equivalentes por patch-id e formata JSON compacto linha a linha', () => {
    const eq = findEquivalentCommits([
      {
        sha: 'aaaaaaa1',
        shortSha: 'aaaaaaa',
        subject: 'fix A',
        terminal: 'T2',
        repoName: 'core-zero',
        additions: 5,
        deletions: 1,
        totalChangedLines: 6,
        binaryFiles: [],
        files: ['x.ts'],
        patchId: 'pid-same',
        exceeds400: false,
        exceeds500: false
      },
      {
        sha: 'bbbbbbb2',
        shortSha: 'bbbbbbb',
        subject: 'fix A copy',
        terminal: 'T3',
        repoName: 'core-zero',
        additions: 5,
        deletions: 1,
        totalChangedLines: 6,
        binaryFiles: [],
        files: ['x.ts'],
        patchId: 'pid-same',
        exceeds400: false,
        exceeds500: false
      }
    ]);
    expect(eq).toHaveLength(1);
    expect(eq[0]?.commits).toHaveLength(2);

    const jsonText = formatJsonLinesCompact({ count: 1 }, 'items', [{ id: 1 }]);
    expect(() => JSON.parse(jsonText)).not.toThrow();
    expect(jsonText.split('\n').length).toBeLessThan(10);
  });

  it('executa auditoria histórica de segredos sem imprimir valores literais nos relatórios', () => {
    const cfg = resolveReleaseManagerConfig();
    const t4 = cfg.terminals.find((t) => t.id === 'T4')!;
    const audit = auditTerminalSecrets(t4);
    const serialized = JSON.stringify(audit);
    expect(serialized).not.toContain('Secret');
    expect(serialized).not.toContain('Match');
    for (const f of audit.findings) {
      expect(f.file).toBeTruthy();
      expect(f.commitShort).toBeTruthy();
      expect(f.ruleId).toBeTruthy();
    }
  });
});
