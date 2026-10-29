import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TerminalRepoConfig } from './config.js';

export interface BundleAuditEntry {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoRoot: string;
  bundlePath: string;
  sizeBytes: number;
  sha256: string;
  sidecarSha256Match: boolean | null;
  verifyOk: boolean;
  verifyDetail: string;
  refsCount: number;
  refs: string[];
  containsCurrentHead: boolean;
  staleOrIncomplete: boolean;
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

export function checkBundlesForTerminal(term: TerminalRepoConfig): BundleAuditEntry[] {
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
    const sizeBytes = statSync(bundlePath).size;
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

    let refs: string[] = [];
    let containsCurrentHead = false;
    try {
      const headsOut = execFileSync('git', ['bundle', 'list-heads', bundlePath], {
        encoding: 'utf8',
        timeout: 5000
      }).trim();
      for (const line of headsOut.split('\n').filter(Boolean)) {
        const [sha = '', ref = ''] = line.split(/\s+/);
        if (ref) refs.push(`${ref}@${sha.slice(0, 7)}`);
        if (headSha && sha === headSha) containsCurrentHead = true;
      }
    } catch {
      refs = [];
    }

    const staleOrIncomplete = !verifyOk || sidecarSha256Match === false || !containsCurrentHead;
    results.push({
      terminal: term.id,
      repoRoot: term.repoRoot,
      bundlePath,
      sizeBytes,
      sha256,
      sidecarSha256Match,
      verifyOk,
      verifyDetail: verifyDetail.split('\n')[0] ?? '',
      refsCount: refs.length,
      refs: refs.slice(0, 25),
      containsCurrentHead,
      staleOrIncomplete
    });
  }
  return results;
}
