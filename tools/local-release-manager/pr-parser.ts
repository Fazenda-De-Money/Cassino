import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TerminalRepoConfig } from './config.js';

export interface ParsedPendingPr {
  id: string;
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoName: string;
  filePath: string;
  title: string;
  baseBranch: string | null;
  baseShaDeclared: string | null;
  baseShaResolved: string | null;
  headBranch: string | null;
  headShaDeclared: string | null;
  headShaResolved: string | null;
  dependenciesText: string;
  testsText: string;
  resultsText: string;
  risksText: string;
  declaredStatus: string;
  publishOrder: string | null;
  validationIssues: string[];
  incomplete: boolean;
  branchMissing: boolean;
}

function tryRevParse(repoRoot: string, ref: string | null): string | null {
  if (!ref || !existsSync(repoRoot)) return null;
  try {
    return execFileSync('git', ['-C', repoRoot, 'rev-parse', ref], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2500
    }).trim();
  } catch {
    return null;
  }
}

function cleanBackticks(raw: string): string {
  return raw.trim().replace(/^`+|`+$/g, '').trim();
}

function extractField(text: string, labels: string[]): string | null {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`^[-*]\\s*\\*\\*${escaped}:?\\*\\*:?\\s*(.+)$`, 'mi');
    const m = text.match(rx);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function extractBranchAndSha(raw: string | null): { branch: string | null; sha: string | null } {
  if (!raw) return { branch: null, sha: null };
  const branchMatch = raw.match(/`([^`\s]+)`/);
  const shaMatch = raw.match(/\b([0-9a-f]{7,40})\b/);
  return {
    branch: branchMatch?.[1] ?? (raw.includes(' ') ? null : cleanBackticks(raw)),
    sha: shaMatch?.[1] ?? null
  };
}

export function parsePendingPrMarkdown(
  filePath: string,
  term: TerminalRepoConfig
): ParsedPendingPr {
  const text = readFileSync(filePath, 'utf8');
  const idFromFile = filePath.split('/').pop()?.replace(/\.md$/i, '') ?? 'UNKNOWN';
  const id = cleanBackticks(extractField(text, ['Identificador']) ?? idFromFile);
  const title = extractField(text, ['Título']) ?? id;

  let baseBranch: string | null = cleanBackticks(extractField(text, ['Branch base']) ?? '') || null;
  let baseShaDeclared: string | null = extractBranchAndSha(extractField(text, ['SHA da base'])).sha;
  if (!baseBranch) {
    const combined = extractField(text, ['Branch base e SHA', 'Branch base e SHA da base']);
    const parsed = extractBranchAndSha(combined);
    baseBranch = parsed.branch;
    baseShaDeclared = baseShaDeclared ?? parsed.sha;
  }

  let headBranch: string | null =
    cleanBackticks(
      extractField(text, ['Branch da implementação', 'Branch da funcionalidade', 'Branch de implementação']) ?? ''
    ) || null;
  let headShaDeclared: string | null = extractBranchAndSha(extractField(text, ['SHA final'])).sha;
  if (!headBranch) {
    const combined = extractField(text, [
      'Branch de implementação e SHA final',
      'Branch da implementação e SHA final'
    ]);
    const parsed = extractBranchAndSha(combined);
    headBranch = parsed.branch;
    headShaDeclared = headShaDeclared ?? parsed.sha;
  }

  const dependenciesText =
    extractField(text, ['Dependências', 'Dependências de outras PRs']) ?? 'Não informado';
  const testsText = extractField(text, ['Testes executados', 'Testes']) ?? 'Não informado';
  const resultsText = extractField(text, ['Resultados', 'Evidências']) ?? 'Não informado';
  const risksText = extractField(text, ['Riscos residuais', 'Riscos']) ?? 'Não informado';
  const declaredStatus =
    cleanBackticks(extractField(text, ['Status local', 'Status']) ?? 'não_informado');
  const publishOrder =
    cleanBackticks(
      extractField(text, ['Ordem futura de publicação', 'Ordem recomendada de publicação futura']) ?? ''
    ) || null;

  const baseShaResolved = tryRevParse(term.repoRoot, baseBranch) ?? tryRevParse(term.repoRoot, baseShaDeclared);
  const headShaResolved = tryRevParse(term.repoRoot, headBranch) ?? tryRevParse(term.repoRoot, headShaDeclared);

  const issues: string[] = [];
  if (!baseBranch) issues.push('Branch base ausente no manifesto');
  if (!headBranch) issues.push('Branch head ausente no manifesto');
  const branchMissing = Boolean(
    (baseBranch && !tryRevParse(term.repoRoot, baseBranch) && !baseShaResolved) ||
      (headBranch && !tryRevParse(term.repoRoot, headBranch) && !headShaResolved)
  );
  if (branchMissing) {
    issues.push(`Branch referenciada não resolvida localmente (${baseBranch ?? '?'} -> ${headBranch ?? '?'})`);
  }
  if (title === id && !text.includes('## Descrição') && !extractField(text, ['Descrição', 'Descrição detalhada'])) {
    issues.push('Título/descrição ausentes');
  }

  return {
    id,
    terminal: term.id,
    repoName: term.repoName,
    filePath,
    title,
    baseBranch,
    baseShaDeclared,
    baseShaResolved,
    headBranch,
    headShaDeclared,
    headShaResolved,
    dependenciesText,
    testsText,
    resultsText,
    risksText,
    declaredStatus,
    publishOrder,
    validationIssues: issues,
    incomplete: !baseBranch || !headBranch || (!headShaResolved && !headShaDeclared),
    branchMissing
  };
}

export function loadTerminalPendingPrs(term: TerminalRepoConfig): {
  terminal: TerminalRepoConfig;
  prs: ParsedPendingPr[];
  secondaryPrFiles: string[];
} {
  const prs: ParsedPendingPr[] = [];
  if (existsSync(term.pendingPrDir)) {
    const files = readdirSync(term.pendingPrDir)
      .filter((f) => /^PR-T0\d-\d+\.md$/i.test(f))
      .sort();
    for (const f of files) {
      prs.push(parsePendingPrMarkdown(resolve(term.pendingPrDir, f), term));
    }
  }
  const secondaryPrFiles: string[] = [];
  if (term.secondaryRepoRoot) {
    const secDir = resolve(term.secondaryRepoRoot, 'docs/pending-prs/terminal-01');
    if (existsSync(secDir)) {
      for (const f of readdirSync(secDir).filter((x) => /^PR-T01-\d+\.md$/i.test(x)).sort()) {
        secondaryPrFiles.push(resolve(secDir, f));
      }
    }
  }
  return { terminal: term, prs, secondaryPrFiles };
}
