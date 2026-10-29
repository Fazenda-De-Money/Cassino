import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LocalObservabilitySnapshot } from '../local-control-plane/monitoring/observability.js';
import {
  buildBundleRecoveryMatrix,
  type BundleAuditEntry,
  type TerminalRecoveryMatrixRow
} from './bundle-checker.js';
import type { ReleaseManagerConfig } from './config.js';
import { renderReleaseDashboardHtml } from './dashboard-html.js';
import {
  buildFileConflictMatrix,
  collectTerminalCommits,
  findEquivalentCommits,
  getCurrentBranchHead,
  getRootCommits,
  listUniqueCommitsForPr,
  summarizeCommitOverlap,
  type CommitStatEntry,
  type ConflictMatrixEntry,
  type EquivalentCommitPair
} from './git-inspector.js';
import {
  classifySharedOverlapFile,
  runNonDestructiveMergeTreePairs,
  type NonDestructiveMergePairResult
} from './merge-analyzer.js';
import { loadTerminalPendingPrs, type ParsedPendingPr } from './pr-parser.js';
import { auditTerminalSecrets, type TerminalSecretAuditSummary } from './secret-auditor.js';
import type { HistoricalSecretGateStatus } from './secret-classifier.js';
import { captureConsistentSnapshot, type ConsistentReleaseSnapshot } from './snapshot-engine.js';
import {
  buildGen2WorktreeInventory,
  type DeduplicatedWorktreeInventory
} from './worktree-discovery.js';

export interface ReleaseSnapshot {
  generatedAt: string;
  localOnly: true;
  remotePublicationAllowed: false;
  rootCommitsByTerminal: Record<string, string[]>;
  activeHeads: Record<string, { branch: string; sha: string } | null>;
  prs: Array<
    ParsedPendingPr & {
      uniqueCommitCount: number;
      conflictsSummary: string;
    }
  >;
  secondaryT1PrCount: number;
  rawCommits: CommitStatEntry[];
  overlap: ReturnType<typeof summarizeCommitOverlap>;
  equivalents: EquivalentCommitPair[];
  conflicts: ConflictMatrixEntry[];
  mergeTreePairs: NonDestructiveMergePairResult[];
  bundles: BundleAuditEntry[];
  recoveryMatrix: TerminalRecoveryMatrixRow[];
  secrets: TerminalSecretAuditSummary[];
  gen2Inventory: DeduplicatedWorktreeInventory;
  consistentSnapshot: ConsistentReleaseSnapshot;
}

export function formatJsonLinesCompact(
  headerObj: Record<string, unknown>,
  arrayKey: string,
  items: unknown[],
  chunkSize = items.length > 220 ? 4 : 1
): string {
  const headerLines = Object.entries(headerObj).map(
    ([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`
  );
  const itemLines: string[] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize).map((x) => JSON.stringify(x));
    const trailingComma = i + chunkSize < items.length ? ',' : '';
    itemLines.push(`    ${slice.join(', ')}${trailingComma}`);
  }
  return [
    '{',
    ...headerLines,
    `  ${JSON.stringify(arrayKey)}: [`,
    ...itemLines,
    '  ]',
    '}',
    ''
  ].join('\n');
}

export async function buildReleaseSnapshot(
  cfg: ReleaseManagerConfig,
  deps: {
    checkBundles: (
      t: ReleaseManagerConfig['terminals'][number],
      secMap?: Map<string, HistoricalSecretGateStatus>
    ) => BundleAuditEntry[];
  }
): Promise<ReleaseSnapshot> {
  const rootCommitsByTerminal: Record<string, string[]> = {};
  const activeHeads: Record<string, { branch: string; sha: string } | null> = {};
  const allPrs: ReleaseSnapshot['prs'] = [];
  const rawCommits: CommitStatEntry[] = [];
  const secrets: TerminalSecretAuditSummary[] = [];
  const cataloguedShas = new Set<string>();
  let secondaryT1PrCount = 0;

  const conflicts = buildFileConflictMatrix(cfg.terminals);
  const mergeTreePairs = runNonDestructiveMergeTreePairs(cfg.terminals);

  for (const term of cfg.terminals) {
    rootCommitsByTerminal[term.id] = getRootCommits(term.repoRoot);
    activeHeads[term.id] = getCurrentBranchHead(term.repoRoot);
    const loadedPrs = loadTerminalPendingPrs(term);
    secondaryT1PrCount += loadedPrs.secondaryPrFiles.length;

    const termConflicts = conflicts.filter((c) => c.terminals.includes(term.id)).map((c) => c.file);
    for (const pr of loadedPrs.prs) {
      const baseRef = pr.baseShaResolved ?? pr.baseBranch ?? term.defaultBaselineRef;
      const headRef = pr.headShaResolved ?? pr.headBranch ?? 'HEAD';
      const prCommits =
        pr.baseBranch && pr.headBranch && !pr.branchMissing
          ? listUniqueCommitsForPr(term.repoRoot, baseRef, headRef)
          : [];
      for (const s of prCommits) cataloguedShas.add(s);
      allPrs.push({
        ...pr,
        uniqueCommitCount: prCommits.length,
        conflictsSummary:
          termConflicts.length > 0 ? termConflicts.join(', ') : 'Sem sobreposição direta de arquivos'
      });
    }

    rawCommits.push(...collectTerminalCommits(term));
    secrets.push(auditTerminalSecrets(term));
  }

  const secMap = new Map(secrets.map((s) => [s.terminal, s.publishStatus]));
  const bundles: BundleAuditEntry[] = [];
  for (const term of cfg.terminals) {
    bundles.push(...deps.checkBundles(term, secMap));
  }
  const recoveryMatrix = buildBundleRecoveryMatrix(bundles);
  const overlap = summarizeCommitOverlap(rawCommits, allPrs);
  const equivalents = findEquivalentCommits(rawCommits);
  const equivalentShas = new Set(equivalents.flatMap((e) => e.commits.map((c) => c.sha)));
  const gen2Inventory = buildGen2WorktreeInventory(cfg, bundles, equivalentShas, cataloguedShas);
  const consistentSnapshot = await captureConsistentSnapshot(cfg);

  return {
    generatedAt: new Date().toISOString(),
    localOnly: true,
    remotePublicationAllowed: false,
    rootCommitsByTerminal,
    activeHeads,
    prs: allPrs,
    secondaryT1PrCount,
    rawCommits,
    overlap,
    equivalents,
    conflicts,
    mergeTreePairs,
    bundles,
    recoveryMatrix,
    secrets,
    gen2Inventory,
    consistentSnapshot
  };
}

export function exportReleaseReports(
  cfg: ReleaseManagerConfig,
  snap: ReleaseSnapshot,
  obs?: LocalObservabilitySnapshot
): string[] {
  mkdirSync(cfg.outputDir, { recursive: true });
  const written: string[] = [];

  const commitInvPath = resolve(cfg.outputDir, 'commit-inventory.json');
  const compactRaw = snap.rawCommits.map((c) => ({
    sha: c.shortSha,
    t: c.terminal,
    repo: c.repoName,
    lines: c.totalChangedLines,
    over500: c.exceeds500,
    subj: c.subject
  }));
  writeFileSync(
    commitInvPath,
    formatJsonLinesCompact(
      {
        generatedAt: snap.generatedAt,
        rawCount: snap.overlap.rawTotal,
        uniqueCount: snap.overlap.uniqueCommitCount,
        gen2UniqueGlobal: snap.gen2Inventory.totalUniqueCommitsGlobal,
        over500Count: snap.rawCommits.filter((c) => c.exceeds500).length
      },
      'commits',
      compactRaw
    ),
    'utf8'
  );
  written.push(commitInvPath);

  const uniqPath = resolve(cfg.outputDir, 'unique-commits.json');
  const bySha = new Map<string, { sha: string; t: string[]; repo: string; lines: number; subj: string }>();
  for (const c of snap.rawCommits) {
    const existing = bySha.get(c.sha);
    if (existing) {
      if (!existing.t.includes(c.terminal)) existing.t.push(c.terminal);
    } else {
      bySha.set(c.sha, {
        sha: c.shortSha,
        t: [c.terminal],
        repo: c.repoName,
        lines: c.totalChangedLines,
        subj: c.subject
      });
    }
  }
  writeFileSync(
    uniqPath,
    formatJsonLinesCompact(
      {
        generatedAt: snap.generatedAt,
        uniqueCount: bySha.size,
        gen2UniqueGlobal: snap.gen2Inventory.totalUniqueCommitsGlobal,
        sharedCount: snap.overlap.sharedCommits.length,
        equivalentGroups: snap.equivalents.length
      },
      'uniqueCommits',
      Array.from(bySha.values())
    ),
    'utf8'
  );
  written.push(uniqPath);

  const snapPath = resolve(cfg.outputDir, 'snapshot-consistent.json');
  writeFileSync(snapPath, `${JSON.stringify(snap.consistentSnapshot, null, 2)}\n`, 'utf8');
  written.push(snapPath);

  const graphPath = resolve(cfg.outputDir, 'pr-dependency-graph.md');
  const secretBlockByTerm = new Map(snap.secrets.map((s) => [s.terminal, s.publishStatus]));
  const graphRows = snap.prs.map((p) => {
    const localState = `${p.declaredStatus} / gate=${secretBlockByTerm.get(p.terminal) ?? 'UNKNOWN'}`;
    const safeCell = (v: string) => v.replaceAll('|', '/').replaceAll('\n', ' ').slice(0, 110);
    return `| \`${p.id}\` | ${p.terminal} | \`${p.repoName}\` | \`${p.baseBranch ?? '—'}\` | \`${p.headBranch ?? '—'}\` | \`${(p.baseShaResolved ?? p.baseShaDeclared ?? '—').slice(0, 7)}\` | \`${(p.headShaResolved ?? p.headShaDeclared ?? '—').slice(0, 7)}\` | ${p.uniqueCommitCount} | ${safeCell(p.dependenciesText)} | ${safeCell(p.resultsText)} | \`${localState}\` | ${safeCell(p.risksText)} | ${safeCell(p.conflictsSummary)} |`;
  });
  const graphMd = [
    '# Grafo de Dependências de Futuras PRs — `CORE_ZERO` (Gen-2)',
    '',
    `- **Gerado em:** ${snap.generatedAt} | **PRs válidas:** ${snap.prs.length} | **Commits únicos Gen-2:** ${snap.gen2Inventory.totalUniqueCommitsGlobal}`,
    `- **Snapshot consistente:** \`${snap.consistentSnapshot.consistent}\` (tentativas: ${snap.consistentSnapshot.attempt}) | **Históricos separados:** \`${snap.rootCommitsByTerminal.T1?.[0]?.slice(0, 7) ?? '?'}\` (FC) vs \`${snap.rootCommitsByTerminal.T4?.[0]?.slice(0, 7) ?? '?'}\` (core-zero)`,
    '',
    '| ID | Terminal | Repositório | Branch base | Branch head | SHA inicial | SHA final | Commits únicos | Dependências | Resultados de testes | Estado local | Riscos | Possíveis conflitos |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...graphRows,
    ''
  ].join('\n');
  writeFileSync(graphPath, graphMd, 'utf8');
  written.push(graphPath);

  const conflictPath = resolve(cfg.outputDir, 'conflict-matrix.md');
  const conflictLines = [
    '# Matriz de Conflitos, `git merge-tree` & Repositórios — `CORE_ZERO`',
    '',
    `- **Divergência de raízes:** \`core-zero-financial-core\` (\`${snap.rootCommitsByTerminal.T1?.[0]?.slice(0, 7) ?? '?'}\`) vs \`core-zero\` (\`${snap.rootCommitsByTerminal.T4?.[0]?.slice(0, 7) ?? '?'}\`) — históricos mantidos separados.`,
    `- **Worktrees ativas:** ${snap.gen2Inventory.repositories.flatMap((r) => r.worktrees).length} | **Equivalentes patch-id:** ${snap.equivalents.length} | **PRs incompletas:** ${snap.prs.filter((p) => p.incomplete || p.branchMissing).length}`,
    '',
    '## Análise Não-Destrutiva `git merge-tree` (`core-zero`)',
    '',
    '| Par | Refs | Merge Limpo? | Arquivos Conflitantes |',
    '| --- | --- | --- | --- |',
    ...snap.mergeTreePairs.map(
      (m) =>
        `| ${m.leftTerminal} × ${m.rightTerminal} | \`${m.leftRef}\` / \`${m.rightRef}\` | ${m.mergeableCleanly ? 'SIM' : 'NÃO'} | ${m.conflictingFiles.join(', ') || '—'} |`
    ),
    '',
    '## Sobreposição por Categoria de Arquivo Compartilhado',
    '',
    '| Categoria | Arquivo | Terminais | Risco | Plano de Integração |',
    '| --- | --- | --- | --- | --- |',
    ...snap.conflicts.map(
      (c) => `| \`${classifySharedOverlapFile(c.file)}\` | \`${c.file}\` | ${c.terminals.join(', ')} | ${c.risk} | ${c.reason} |`
    ),
    ''
  ].join('\n');
  writeFileSync(conflictPath, conflictLines, 'utf8');
  written.push(conflictPath);

  const bundlePath = resolve(cfg.outputDir, 'bundle-verification.md');
  const bundleMd = [
    '# Verificação de Bundles & Matriz de Recuperação — `CORE_ZERO`',
    '',
    '| Terminal | Bundle | Data | Perm | SHA-256 | Verify | Refs | Faltantes vs HEAD | Sensível? | Status |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...snap.bundles.map(
      (b) =>
        `| ${b.terminal} | \`${b.bundlePath}\` | ${b.generatedAt.slice(0, 19)}Z | \`${b.modeOctal}\` | \`${b.sha256.slice(0, 12)}...\` | ${b.verifyOk ? 'OK' : 'FAIL'} | ${b.refsCount} | ${b.commitsMissingFromHead} | ${b.containsSensitiveHistory ? 'SIM' : 'NÃO'} | ${b.staleOrIncomplete ? 'DEFASADO' : 'Íntegro'} |`
    ),
    '',
    '## Matriz de Recuperação por Terminal',
    '',
    '| Terminal | Bundle Mais Recente | Íntegro? | Em dia c/ HEAD? | Faltantes | Recomendação |',
    '| --- | --- | --- | --- | --- | --- |',
    ...snap.recoveryMatrix.map(
      (r) =>
        `| ${r.terminal} | \`${r.latestBundlePath ?? 'AUSENTE'}\` | ${r.integrityOk ? 'SIM' : 'NÃO'} | ${r.upToDateWithHead ? 'SIM' : 'NÃO'} | ${r.missingCommitsCount} | ${r.recommendation} |`
    ),
    ''
  ].join('\n');
  writeFileSync(bundlePath, bundleMd, 'utf8');
  written.push(bundlePath);

  const orderPath = resolve(cfg.outputDir, 'publication-order.md');
  const orderMd = [
    '# Plano Documental de Ordem Futura de Publicação (`LOCAL_ONLY = TRUE`)',
    '',
    '> **Documento exclusivamente informativo.** `REMOTE_PUBLICATION_ALLOWED = FALSE`.',
    '',
    '## Fase 1 — Repositório `core-zero-financial-core` (`Terminal 1`)',
    ...snap.prs
      .filter((p) => p.terminal === 'T1')
      .map((p, i) => `${i + 1}. \`${p.id}\` (\`${p.headBranch}\`) — gate histórico: \`${secretBlockByTerm.get('T1')}\``),
    '',
    '## Fase 2 — Monorepo `core-zero` (`Terminal 2 -> Terminal 3 -> Terminal 4`)',
    ...(['T2', 'T3', 'T4'] as const).map(
      (t) =>
        `- **${t}:** ${snap.prs.filter((p) => p.terminal === t).length} PRs | gate histórico: \`${secretBlockByTerm.get(t)}\``
    ),
    ''
  ].join('\n');
  writeFileSync(orderPath, orderMd, 'utf8');
  written.push(orderPath);

  const dashboardPath = resolve(cfg.outputDir, 'dashboard.html');
  writeFileSync(dashboardPath, renderReleaseDashboardHtml(snap, obs), 'utf8');
  written.push(dashboardPath);

  return written;
}
