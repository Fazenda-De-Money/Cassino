import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TerminalRepoConfig } from './config.js';
import type { HistoricalSecretGateStatus } from './secret-classifier.js';

export interface BundleAuditEntry {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoRoot: string;
  bundlePath: string;
  generatedAt: string;
  sizeBytes: number;
  modeOctal: string;
  restrictedPermissionsOk: boolean;
  sha256: string;
  sidecarSha256Match: boolean | null;
  verifyOk: boolean;
  verifyDetail: string;
  refsCount: number;
  refs: string[];
  containsCurrentHead: boolean;
  commitsMissingFromHead: number;
  containsSensitiveHistory: boolean;
  staleOrIncomplete: boolean;
}

export interface TerminalRecoveryMatrixRow {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  latestBundlePath: string | null;
  integrityOk: boolean;
  upToDateWithHead: boolean;
  missingCommitsCount: number;
  sensitiveHistoryFlag: boolean;
  recommendation: string;
}

function sha256File(filePath: string): string {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

export function discoverBundlesForTerminal(term: TerminalRepoConfig): string[] {
  const found: string[] = [];
  for (const dir of term.bundleSearchRoots) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.bundle')) continue;
      if (term.id === 'T3' && !file.includes('t03') && !file.includes('terminal-03')) continue;
      found.push(resolve(dir, file));
    }
  }
  return Array.from(new Set(found)).sort();
}

export function checkBundlesForTerminal(
  term: TerminalRepoConfig,
  secretStatusByTerminal?: Map<string, HistoricalSecretGateStatus>
): BundleAuditEntry[] {
  const bundlePaths = discoverBundlesForTerminal(term);
  let headSha = '';
  try {
    headSha = execFileSync('git', ['-C', term.repoRoot, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      timeout: 2500
    }).trim();
  } catch {
    headSha = '';
  }

  const results: BundleAuditEntry[] = [];
  for (const bundlePath of bundlePaths) {
    const st = statSync(bundlePath);
    const sizeBytes = st.size;
    const generatedAt = st.mtime.toISOString();
    const mode = st.mode & 0o777;
    const modeOctal = `0o${mode.toString(8).padStart(3, '0')}`;
    const restrictedPermissionsOk = (mode & 0o077) === 0;
    const sha256 = sha256File(bundlePath);
    const sidecarPath = `${bundlePath}.sha256`;
    let sidecarSha256Match: boolean | null = null;
    if (existsSync(sidecarPath)) {
      const sidecarHex = readFileSync(sidecarPath, 'utf8').trim().split(/\s+/)[0] ?? '';
      sidecarSha256Match = sidecarHex === sha256;
    }

    let verifyOk = false;
    let verifyDetail = '';
    try {
      verifyDetail = execFileSync('git', ['-C', term.repoRoot, 'bundle', 'verify', bundlePath], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5000
      }).trim();
      verifyOk = true;
    } catch (err) {
      verifyOk = false;
      verifyDetail = err instanceof Error ? err.message : String(err);
    }

    const refs: string[] = [];
    const headShasInBundle: string[] = [];
    let containsCurrentHead = false;
    try {
      const headsOut = execFileSync('git', ['bundle', 'list-heads', bundlePath], {
        encoding: 'utf8',
        timeout: 5000
      }).trim();
      for (const line of headsOut.split('\n').filter(Boolean)) {
        const [sha = '', ref = ''] = line.split(/\s+/);
        if (ref) refs.push(`${ref}@${sha.slice(0, 7)}`);
        if (/^[0-9a-f]{40}$/i.test(sha)) headShasInBundle.push(sha);
        if (headSha && sha === headSha) containsCurrentHead = true;
      }
    } catch {
      // ignore
    }

    let commitsMissingFromHead = 0;
    if (verifyOk && headSha && headShasInBundle.length > 0 && !containsCurrentHead) {
      try {
        const exclusions = headShasInBundle.slice(0, 40).map((s) => `^${s}`);
        const cntOut = execFileSync(
          'git',
          ['-C', term.repoRoot, 'rev-list', '--count', headSha, ...exclusions],
          { encoding: 'utf8', timeout: 5000 }
        ).trim();
        commitsMissingFromHead = Number(cntOut) || 0;
        if (commitsMissingFromHead === 0) containsCurrentHead = true;
      } catch {
        commitsMissingFromHead = -1;
      }
    }

    const termSecStatus = secretStatusByTerminal?.get(term.id);
    const containsSensitiveHistory =
      termSecStatus === 'BLOCKED_HISTORICAL_SECRET' || termSecStatus === 'ROTATION_REQUIRED';
    const staleOrIncomplete =
      !verifyOk ||
      sidecarSha256Match === false ||
      !containsCurrentHead ||
      commitsMissingFromHead > 0;

    results.push({
      terminal: term.id,
      repoRoot: term.repoRoot,
      bundlePath,
      generatedAt,
      sizeBytes,
      modeOctal,
      restrictedPermissionsOk,
      sha256,
      sidecarSha256Match,
      verifyOk,
      verifyDetail: verifyDetail.split('\n')[0] ?? '',
      refsCount: refs.length,
      refs: refs.slice(0, 25),
      containsCurrentHead,
      commitsMissingFromHead,
      containsSensitiveHistory,
      staleOrIncomplete
    });
  }
  return results;
}

export function buildBundleRecoveryMatrix(
  bundles: BundleAuditEntry[]
): TerminalRecoveryMatrixRow[] {
  const terminals: Array<'T1' | 'T2' | 'T3' | 'T4'> = ['T1', 'T2', 'T3', 'T4'];
  return terminals.map((term) => {
    const own = bundles
      .filter((b) => b.terminal === term)
      .sort((a, b) => a.commitsMissingFromHead - b.commitsMissingFromHead || b.generatedAt.localeCompare(a.generatedAt));
    const best = own[0];
    if (!best) {
      return {
        terminal: term,
        latestBundlePath: null,
        integrityOk: false,
        upToDateWithHead: false,
        missingCommitsCount: -1,
        sensitiveHistoryFlag: false,
        recommendation: 'Gerar bundle de recuperação isolado antes de qualquer operação de release.'
      };
    }
    const permWarn = best.containsSensitiveHistory && !best.restrictedPermissionsOk
      ? 'Restringir permissões locais do bundle com chmod 0600 e não incluir em artefatos públicos.'
      : 'Manter bundle isolado fora do tree de publicação.';
    const staleNote =
      best.commitsMissingFromHead > 0
        ? `Defasado em ${best.commitsMissingFromHead} commit(s) frente ao HEAD atual; gerar novo snapshot bundle.`
        : 'Atualizado em relação ao HEAD.';
    return {
      terminal: term,
      latestBundlePath: best.bundlePath,
      integrityOk: best.verifyOk,
      upToDateWithHead: best.containsCurrentHead && best.commitsMissingFromHead === 0,
      missingCommitsCount: best.commitsMissingFromHead,
      sensitiveHistoryFlag: best.containsSensitiveHistory,
      recommendation: `${staleNote} ${permWarn}`
    };
  });
}
