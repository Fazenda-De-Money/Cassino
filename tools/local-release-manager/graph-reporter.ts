import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BundleAuditEntry } from './bundle-checker.js';
import type { ReleaseManagerConfig } from './config.js';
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
import { loadTerminalPendingPrs, type ParsedPendingPr } from './pr-parser.js';
import { auditTerminalSecrets, type TerminalSecretAuditSummary } from './secret-auditor.js';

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
  bundles: BundleAuditEntry[];
  secrets: TerminalSecretAuditSummary[];
}

export function formatJsonLinesCompact(
  headerObj: Record<string, unknown>,
  arrayKey: string,
  items: unknown[]
): string {
  const headerLines = Object.entries(headerObj).map(
    ([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`
  );
  const itemLines = items.map(
    (item, idx) => `    ${JSON.stringify(item)}${idx + 1 < items.length ? ',' : ''}`
  );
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

export function buildReleaseSnapshot(
  cfg: ReleaseManagerConfig,
  deps: {
    checkBundles: (t: ReleaseManagerConfig['terminals'][number]) => BundleAuditEntry[];
  }
): ReleaseSnapshot {
  const rootCommitsByTerminal: Record<string, string[]> = {};
  const activeHeads: Record<string, { branch: string; sha: string } | null> = {};
  const allPrs: ReleaseSnapshot['prs'] = [];
  const rawCommits: CommitStatEntry[] = [];
  const bundles: BundleAuditEntry[] = [];
  const secrets: TerminalSecretAuditSummary[] = [];
  let secondaryT1PrCount = 0;

  const conflicts = buildFileConflictMatrix(cfg.terminals);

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
      allPrs.push({
        ...pr,
        uniqueCommitCount: prCommits.length,
        conflictsSummary:
          termConflicts.length > 0 ? termConflicts.join(', ') : 'Sem sobreposição direta de arquivos'
      });
    }

    rawCommits.push(...collectTerminalCommits(term));
    bundles.push(...deps.checkBundles(term));
    secrets.push(auditTerminalSecrets(term));
  }

  const overlap = summarizeCommitOverlap(rawCommits, allPrs);
  const equivalents = findEquivalentCommits(rawCommits);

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
    bundles,
    secrets
  };
}

export function exportReleaseReports(
  cfg: ReleaseManagerConfig,
  snap: ReleaseSnapshot
): string[] {
  mkdirSync(cfg.outputDir, { recursive: true });
  const written: string[] = [];

  // 1. commit-inventory.json (compacto: 1 entrada/linha)
  const commitInvPath = resolve(cfg.outputDir, 'commit-inventory.json');
  const compactRaw = snap.rawCommits.map((c) => ({
    sha: c.shortSha,
    terminal: c.terminal,
    repo: c.repoName,
    lines: c.totalChangedLines,
    add: c.additions,
    del: c.deletions,
    over500: c.exceeds500,
    bin: c.binaryFiles.length,
    subject: c.subject
  }));
  writeFileSync(
    commitInvPath,
    formatJsonLinesCompact(
      {
        generatedAt: snap.generatedAt,
        rawCount: snap.overlap.rawTotal,
        uniqueCount: snap.overlap.uniqueCommitCount,
        over500Count: snap.rawCommits.filter((c) => c.exceeds500).length
      },
      'commits',
      compactRaw
    ),
    'utf8'
  );
  written.push(commitInvPath);

  // 2. unique-commits.json (compacto: deduplicado por SHA)
  const uniqPath = resolve(cfg.outputDir, 'unique-commits.json');
  const bySha = new Map<string, { sha: string; terminals: string[]; repo: string; lines: number; subject: string }>();
  for (const c of snap.rawCommits) {
    const existing = bySha.get(c.sha);
    if (existing) {
      if (!existing.terminals.includes(c.terminal)) existing.terminals.push(c.terminal);
    } else {
      bySha.set(c.sha, {
        sha: c.shortSha,
        terminals: [c.terminal],
        repo: c.repoName,
        lines: c.totalChangedLines,
        subject: c.subject
      });
    }
  }
  writeFileSync(
    uniqPath,
    formatJsonLinesCompact(
      {
        generatedAt: snap.generatedAt,
        uniqueCount: bySha.size,
        sharedCount: snap.overlap.sharedCommits.length,
        equivalentGroups: snap.equivalents.length
      },
      'uniqueCommits',
      Array.from(bySha.values())
    ),
    'utf8'
  );
  written.push(uniqPath);

  // 3. pr-dependency-graph.md (todos os 13 campos obrigatórios por PR)
  const graphPath = resolve(cfg.outputDir, 'pr-dependency-graph.md');
  const secretBlockByTerm = new Map(snap.secrets.map((s) => [s.terminal, s.publishStatus]));
  const graphRows = snap.prs.map((p) => {
    const localState = `${p.declaredStatus} / sec=${secretBlockByTerm.get(p.terminal) ?? 'UNKNOWN'}`;
    const safeCell = (v: string) => v.replaceAll('|', '/').replaceAll('\n', ' ').slice(0, 120);
    return `| \`${p.id}\` | ${p.terminal} | \`${p.repoName}\` | \`${p.baseBranch ?? '—'}\` | \`${p.headBranch ?? '—'}\` | \`${(p.baseShaResolved ?? p.baseShaDeclared ?? '—').slice(0, 7)}\` | \`${(p.headShaResolved ?? p.headShaDeclared ?? '—').slice(0, 7)}\` | ${p.uniqueCommitCount} | ${safeCell(p.dependenciesText)} | ${safeCell(p.resultsText)} | \`${localState}\` | ${safeCell(p.risksText)} | ${safeCell(p.conflictsSummary)} |`;
  });
  const graphMd = [
    '# Grafo de Dependências de Futuras PRs — `CORE_ZERO`',
    '',
    `- **Gerado em:** ${snap.generatedAt} | **PRs válidas catalogadas:** ${snap.prs.length} | **Commits únicos:** ${snap.overlap.uniqueCommitCount}`,
    `- **Divergência de repositórios:** \`core-zero-financial-core\` (root \`${snap.rootCommitsByTerminal.T1?.[0]?.slice(0, 7) ?? '?'}\`) vs \`core-zero\` (root \`${snap.rootCommitsByTerminal.T4?.[0]?.slice(0, 7) ?? '?'}\`)`,
    '',
    '| ID | Terminal | Repositório | Branch base | Branch head | SHA inicial | SHA final | Commits únicos | Dependências | Resultados de testes | Estado local | Riscos | Possíveis conflitos |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...graphRows,
    ''
  ].join('\n');
  writeFileSync(graphPath, graphMd, 'utf8');
  written.push(graphPath);

  // 4. conflict-matrix.md
  const conflictPath = resolve(cfg.outputDir, 'conflict-matrix.md');
  const conflictLines = [
    '# Matriz de Conflitos e Divergências entre Terminais — `CORE_ZERO`',
    '',
    `- **Divergência entre repositórios:** \`core-zero-financial-core\` (\`${snap.rootCommitsByTerminal.T1?.[0]?.slice(0, 7) ?? '?'}\`) e \`core-zero\` (\`${snap.rootCommitsByTerminal.T4?.[0]?.slice(0, 7) ?? '?'}\`) possuem históricos separados (não mesclar automaticamente).`,
    `- **Commits compartilhados (mesmo SHA entre worktrees):** ${snap.overlap.sharedCommits.length}`,
    `- **Commits equivalentes via git patch-id:** ${snap.equivalents.length}`,
    `- **PRs com manifesto incompleto/branch ausente:** ${snap.prs.filter((p) => p.incomplete || p.branchMissing).length}`,
    '',
    '## Sobreposição de Arquivos no Monorepo `core-zero`',
    '',
    '| Arquivo | Terminais | Risco | Recomendação |',
    '| --- | --- | --- | --- |',
    ...snap.conflicts.map((c) => `| \`${c.file}\` | ${c.terminals.join(', ')} | ${c.risk} | ${c.reason} |`),
    ...(snap.equivalents.length > 0
      ? [
          '',
          '## Grupos de Commits Equivalentes (`patch-id`)',
          ...snap.equivalents.slice(0, 20).map(
            (e) => `- \`${e.patchId.slice(0, 12)}\`: ${e.commits.map((c) => `${c.terminal}:${c.shortSha} (${c.subject})`).join(' | ')}`
          )
        ]
      : []),
    ''
  ].join('\n');
  writeFileSync(conflictPath, conflictLines, 'utf8');
  written.push(conflictPath);

  // 5. bundle-verification.md
  const bundlePath = resolve(cfg.outputDir, 'bundle-verification.md');
  const bundleMd = [
    '# Verificação de Bundles Locais — `CORE_ZERO`',
    '',
    '| Terminal | Bundle | Tamanho (B) | SHA-256 | `git bundle verify` | Refs | Contém HEAD atual? | Status |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...snap.bundles.map(
      (b) =>
        `| ${b.terminal} | \`${b.bundlePath}\` | ${b.sizeBytes} | \`${b.sha256.slice(0, 12)}...\` | ${b.verifyOk ? 'OK' : 'FAIL'} | ${b.refsCount} | ${b.containsCurrentHead ? 'SIM' : 'NÃO'} | ${b.staleOrIncomplete ? 'INCOMPLETO/DESATUALIZADO' : 'Íntegro'} |`
    ),
    ''
  ].join('\n');
  writeFileSync(bundlePath, bundleMd, 'utf8');
  written.push(bundlePath);

  // 6. publication-order.md (exclusivamente documental)
  const orderPath = resolve(cfg.outputDir, 'publication-order.md');
  const orderMd = [
    '# Plano Documental de Ordem Futura de Publicação (`LOCAL_ONLY = TRUE`)',
    '',
    '> **Documento exclusivamente informativo.** `REMOTE_PUBLICATION_ALLOWED = FALSE`. Nenhuma publicação automática existe.',
    '',
    '## Fase 1 — Repositório `core-zero-financial-core` (`Terminal 1`)',
    ...snap.prs
      .filter((p) => p.terminal === 'T1')
      .map((p, i) => `${i + 1}. \`${p.id}\` (\`${p.headBranch}\`) — status histórico: \`${secretBlockByTerm.get('T1')}\``),
    '',
    '## Fase 2 — Monorepo `core-zero` (`Terminal 2 -> Terminal 3 -> Terminal 4`)',
    '- **Regra de merge:** resolver aditivamente `AGENTS.md` e `.gitignore` onde houver interseção `T2 ∩ T4`, após saneamento/rotação de credenciais históricas.',
    ...(['T2', 'T3', 'T4'] as const).map(
      (t) =>
        `- **${t}:** ${snap.prs.filter((p) => p.terminal === t).length} PRs catalogadas | histórico de segredos: \`${secretBlockByTerm.get(t)}\``
    ),
    ''
  ].join('\n');
  writeFileSync(orderPath, orderMd, 'utf8');
  written.push(orderPath);

  return written;
}
