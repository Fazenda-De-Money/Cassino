import type { LocalObservabilitySnapshot } from '../local-control-plane/monitoring/observability.js';
import type { ReleaseSnapshot } from './graph-reporter.js';

export function escapeHtml(input: unknown): string {
  const s = String(input ?? '');
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function badge(text: string, tone: 'ok' | 'warn' | 'bad' | 'info' = 'info'): string {
  return `<span class="badge ${tone}">${escapeHtml(text)}</span>`;
}

function renderTable(headers: string[], rows: string[][]): string {
  const th = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const body =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}">Nenhum registro encontrado.</td></tr>`
      : rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
}

export function renderReleaseDashboardHtml(
  snap: ReleaseSnapshot,
  obs?: LocalObservabilitySnapshot
): string {
  const worktrees = snap.gen2Inventory.repositories.flatMap((r) => r.worktrees);
  const over400 = snap.rawCommits.filter((c) => c.exceeds400).length;
  const over500 = snap.rawCommits.filter((c) => c.exceeds500).length;
  const t4Over500 = snap.rawCommits.filter((c) => c.terminal === 'T4' && c.exceeds500).length;
  const incompletePrs = snap.prs.filter((p) => p.incomplete || p.branchMissing).length;

  const worktreeRows = worktrees.map((w) => [
    `<strong>${escapeHtml(w.terminal)}</strong> (${escapeHtml(w.role)})`,
    `<code>${escapeHtml(w.repoName)}</code>`,
    `<code>${escapeHtml(w.branch ?? 'N/A')}</code>`,
    `<code>${escapeHtml((w.headSha ?? 'N/A').slice(0, 7))}</code>`,
    `${w.rangeCommitsCount}`,
    `${w.prFilesCount}`,
    w.dirtyFilesCount === 0 ? badge('LIMPA', 'ok') : badge(`${w.dirtyFilesCount} dirty`, 'warn')
  ]);

  const terminalSizeRows = (['T1', 'T2', 'T3', 'T4'] as const).map((t) => {
    const cs = snap.rawCommits.filter((c) => c.terminal === t);
    const maxC = cs.length > 0 ? cs.reduce((m, c) => (c.totalChangedLines > m.totalChangedLines ? c : m), cs[0]!) : null;
    const bins = cs.filter((c) => c.binaryFiles.length > 0).length;
    return [
      `<strong>${t}</strong>`,
      `${snap.prs.filter((p) => p.terminal === t).length}`,
      `${cs.length}`,
      `${cs.filter((c) => c.exceeds400).length}`,
      `${cs.filter((c) => c.exceeds500).length}`,
      maxC ? `<code>${escapeHtml(maxC.shortSha)}</code> (${maxC.totalChangedLines})` : '—',
      `${bins}`
    ];
  });

  const secretRows = snap.secrets.map((s) => [
    `<strong>${escapeHtml(s.terminal)}</strong>`,
    s.workingTreeClean ? badge('LIMPA', 'ok') : badge('SUJA', 'bad'),
    s.fullHistoryClean ? badge('LIMPO', 'ok') : badge('HISTÓRICO SENSÍVEL', 'warn'),
    badge(
      s.publishStatus,
      s.publishStatus === 'CLEAN' ? 'ok' : s.publishStatus.startsWith('BLOCKED') ? 'bad' : 'warn'
    ),
    `${s.findings.length}`,
    `${s.localTagsCount} / ${s.binaryTrackedFilesCount}`
  ]);

  const bundleRows = snap.recoveryMatrix.map((r) => [
    `<strong>${escapeHtml(r.terminal)}</strong>`,
    `<code>${escapeHtml(r.latestBundlePath ?? 'AUSENTE')}</code>`,
    r.integrityOk ? badge('OK', 'ok') : badge('FALHA', 'bad'),
    r.upToDateWithHead ? badge('EM DIA', 'ok') : badge(`${r.missingCommitsCount} atrás`, 'warn'),
    r.sensitiveHistoryFlag ? badge('SIM', 'warn') : badge('NÃO', 'ok'),
    escapeHtml(r.recommendation)
  ]);

  const mergeRows = snap.mergeTreePairs.map((m) => [
    `<strong>${escapeHtml(m.leftTerminal)} × ${escapeHtml(m.rightTerminal)}</strong>`,
    m.mergeableCleanly ? badge('LIMPO', 'ok') : badge('CONFLITO', 'bad'),
    `<code>${escapeHtml(m.conflictingFiles.join(', ') || '—')}</code>`
  ]);

  const overlapRows = snap.conflicts.slice(0, 40).map((c) => [
    `<code>${escapeHtml(c.file)}</code>`,
    escapeHtml(c.terminals.join(', ')),
    badge(c.risk, c.risk === 'HIGH' ? 'bad' : c.risk === 'MEDIUM' ? 'warn' : 'info'),
    escapeHtml(c.reason)
  ]);

  const serviceRows = (obs?.services ?? []).map((s) => [
    `<strong>${escapeHtml(s.id)}</strong>`,
    escapeHtml(s.terminal),
    s.id === 'game-engine' ? '<code>core-zero-t02-game-engine</code> (:8081)' : escapeHtml(s.version),
    badge(s.status, s.status === 'ONLINE' ? 'ok' : s.status === 'DEGRADED' ? 'warn' : 'bad'),
    s.livenessLatencyMs !== null ? `${s.livenessLatencyMs} ms` : '—',
    s.rssMiB !== null ? `${s.rssMiB} MiB` : '—',
    s.queuePending !== null ? `${s.queuePending} / DLQ=${s.queueOpenDlq ?? 0}` : '—'
  ]);

  const prRows = snap.prs.map((p) => [
    `<code>${escapeHtml(p.id)}</code>`,
    escapeHtml(p.terminal),
    `<code>${escapeHtml(p.baseBranch ?? '—')}</code> → <code>${escapeHtml(p.headBranch ?? '—')}</code>`,
    `<code>${escapeHtml((p.baseShaResolved ?? p.baseShaDeclared ?? '—').slice(0, 7))}..${escapeHtml((p.headShaResolved ?? p.headShaDeclared ?? '—').slice(0, 7))}</code>`,
    `${p.uniqueCommitCount}`,
    escapeHtml(p.dependenciesText.slice(0, 70)),
    escapeHtml(p.resultsText.slice(0, 70)),
    escapeHtml(p.risksText.slice(0, 70))
  ]);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>CORE_ZERO — Painel Local de Release</title>
<style>
  :root { color-scheme: dark; --bg: #0f1419; --card: #161d24; --line: #27323f; --fg: #e6edf3; --muted: #8b9bb0; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); line-height: 1.45; }
  header, main { max-width: 1280px; margin: 0 auto; padding: 16px 20px; }
  .banner { background: #1c2430; border: 1px solid #304256; border-radius: 8px; padding: 12px 16px; display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; margin: 16px 0; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; }
  .card small { color: var(--muted); display: block; }
  .card strong { font-size: 1.25rem; }
  h2 { margin: 22px 0 8px; font-size: 1.05rem; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 0.84rem; margin-bottom: 12px; }
  th, td { border: 1px solid var(--line); padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #1b242d; }
  code { font-family: ui-monospace, monospace; font-size: 0.8rem; }
  .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 0.72rem; font-weight: 600; }
  .ok { background: #143d2b; color: #7ee787; }
  .warn { background: #3e2e10; color: #f2cc60; }
  .bad { background: #4a171c; color: #ff7b72; }
  .info { background: #172b45; color: #79c0ff; }
</style>
</head>
<body>
<header>
  <div class="banner">
    <div><strong>CORE_ZERO — Painel Local de Release (Somente Leitura)</strong><br /><small>Gerado em ${escapeHtml(snap.generatedAt)} | Ordem futura: Fase 1 (T1 Financial Core) → Fase 2 (T2 → T3 → T4 monorepo)</small></div>
    <div>${badge('LOCAL_ONLY = TRUE', 'ok')} ${badge('REMOTE_PUBLICATION_ALLOWED = FALSE', 'warn')}</div>
  </div>
  <div class="kpis">
    <div class="card"><small>Worktrees / Terminais</small><strong>${worktrees.length} / 4</strong></div>
    <div class="card"><small>PRs Mapeadas (Incompletas)</small><strong>${snap.prs.length} (${incompletePrs})</strong></div>
    <div class="card"><small>Commits Únicos Gen-2 / Brutos</small><strong>${snap.gen2Inventory.totalUniqueCommitsGlobal} / ${snap.overlap.rawTotal}</strong></div>
    <div class="card"><small>Equivalentes patch-id</small><strong>${snap.equivalents.length}</strong></div>
    <div class="card"><small>Commits &gt;400 / &gt;500 (T4)</small><strong>${over400} / ${over500} (${t4Over500})</strong></div>
    <div class="card"><small>Snapshot Consistente</small><strong>${snap.consistentSnapshot.consistent ? 'SIM' : 'NÃO'}</strong></div>
  </div>
</header>
<main>
  <h2>1. Terminais, Worktrees e Snapshot Consistente</h2>
  ${renderTable(['Terminal', 'Repositório', 'Branch', 'HEAD', 'Commits', 'Manifests PR', 'Working Tree'], worktreeRows)}
  <h2>2. Serviços Locais &amp; Observabilidade (Game Engine originado em T2 :8081)</h2>
  ${obs ? renderTable(['Serviço', 'Terminal', 'Versão / Origem', 'Status', 'Latência', 'RSS', 'Fila / DLQ'], serviceRows) : '<p>Use <code>pnpm run release -- dashboard</code> em <code>127.0.0.1:8095</code> ou consulte <code>/metrics</code> e <code>/api/snapshot</code> para probes ao vivo.</p>'}
  <h2>3. Gate Histórico de Segredos (5 Estados) &amp; Tags/Binários</h2>
  ${renderTable(['Terminal', 'Working Tree', 'Histórico Completo', 'Gate de Publicação', 'Achados (Redigidos)', 'Tags / Binários'], secretRows)}
  <h2>4. Bundles &amp; Matriz de Recuperação Local</h2>
  ${renderTable(['Terminal', 'Bundle Mais Recente', 'Integridade', 'Sincronia HEAD', 'Hist. Sensível', 'Recomendação'], bundleRows)}
  <h2>5. Tamanho de Commits por Terminal (Meta ≤ 400 / Limite ≤ 500)</h2>
  ${renderTable(['Terminal', 'PRs', 'Commits', '&gt; 400', '&gt; 500', 'Maior Commit', 'Binários'], terminalSizeRows)}
  <h2>6. Análise Não-Destrutiva git merge-tree &amp; Sobreposições</h2>
  ${renderTable(['Par', 'Merge Limpo?', 'Conflitos Reais'], mergeRows)}
  ${renderTable(['Arquivo Compartilhado', 'Terminais', 'Risco', 'Motivo'], overlapRows)}
  <h2>7. Futuras PRs, Dependências, Testes &amp; Riscos Residuais (${snap.prs.length} PRs)</h2>
  ${renderTable(['PR', 'T', 'Branches', 'SHAs', 'Únicos', 'Dependências', 'Resultados', 'Riscos'], prRows)}
  <div class="card"><small>Limitações honestas do ambiente local</small><code>codeql</code>, <code>docker</code>, <code>prometheus</code> binário, <code>otel-collector</code> e <code>syft</code> standalone não estão instalados localmente; <code>grype</code> sofreu timeout offline ao atualizar base de CVEs.</div>
</main>
</body>
</html>
`;
}
