import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TerminalRepoConfig } from './config.js';

export interface HistoricalSecretFinding {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  source: 'gitleaks_git' | 'git_history_credential_pattern' | 'runtime_artifact';
  ruleId: string;
  classification: 'SYNTHETIC_HISTORY_CREDENTIAL' | 'TEST_LITERAL_API_KEY' | 'RUNTIME_EXPOSURE';
  file: string;
  commitShort: string;
  line: number;
  blockingPublish: boolean;
  remediation: string;
}

export interface TerminalSecretAuditSummary {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoRoot: string;
  baseRange: string;
  gitleaksAvailable: boolean;
  findings: HistoricalSecretFinding[];
  runtimeArtifactsScanned: Array<{ file: string; bytes: number; findingsCount: number }>;
  publishStatus: 'CLEAR' | 'BLOCKED_HISTORICAL_SECRET';
}

const RUNTIME_SECRET_REGEXES: Array<{ ruleId: string; rx: RegExp }> = [
  { ruleId: 'hs256-jwt-token', rx: /\beyJhbGciOiJIUzI1Ni[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g },
  { ruleId: 'bearer-secret', rx: /\bBearer\s+[A-Za-z0-9._-]{24,}/g },
  { ruleId: 'private-key-pem', rx: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g }
];

function scanHistoricalSyntheticCredentials(term: TerminalRepoConfig): HistoricalSecretFinding[] {
  if (!existsSync(term.repoRoot)) return [];
  const findings: HistoricalSecretFinding[] = [];
  // Detecta commits históricos onde credenciais/senhas literais de UI/README foram adicionadas e depois removidas (ex.: dbd3e0d do T3)
  try {
    const out = execFileSync(
      'git',
      ['-C', term.repoRoot, 'log', '--format=%h|%s', `${term.defaultBaselineRef}..HEAD`],
      { encoding: 'utf8', timeout: 8000 }
    );
    for (const line of out.split('\n')) {
      const [shortSha = '', subj = ''] = line.split('|', 2);
      if (!shortSha) continue;
      const low = subj.toLowerCase();
      if (low.includes('remover senha literal') || (low.includes('cred') && low.includes('remov'))) {
        const files = execFileSync(
          'git',
          ['-C', term.repoRoot, 'diff-tree', '--no-commit-id', '--name-only', '-r', shortSha],
          { encoding: 'utf8', timeout: 4000 }
        )
          .trim()
          .split('\n')
          .filter(Boolean);
        for (const file of files) {
          findings.push({
            terminal: term.id,
            source: 'git_history_credential_pattern',
            ruleId: 'historical-removed-literal-credential',
            classification: 'SYNTHETIC_HISTORY_CREDENTIAL',
            file,
            commitShort: `pre-${shortSha}`,
            line: 0,
            blockingPublish: true,
            remediation:
              'Embora removida no HEAD atual, a credencial sintética persiste no histórico anterior; rotacionar/limpar antes de eventual publicação externa (sem reescrever histórico automaticamente).'
          });
        }
      }
    }
  } catch {
    // ignore
  }
  return findings;
}

export function auditTerminalSecrets(term: TerminalRepoConfig): TerminalSecretAuditSummary {
  const findings: HistoricalSecretFinding[] = [];
  const range = `${term.defaultBaselineRef}..HEAD`;
  let gitleaksAvailable = false;

  const tmp = mkdtempSync(join(tmpdir(), 'cz-gl-audit-'));
  const reportFile = resolve(tmp, 'gl.json');
  try {
    const probe = spawnSync('mise', ['exec', 'gitleaks@latest', '--', 'gitleaks', 'version'], {
      encoding: 'utf8',
      timeout: 5000
    });
    gitleaksAvailable = probe.status === 0;
    if (gitleaksAvailable && existsSync(term.repoRoot)) {
      spawnSync(
        'mise',
        [
          'exec',
          'gitleaks@latest',
          '--',
          'gitleaks',
          'git',
          term.repoRoot,
          `--log-opts=${range}`,
          '--report-format',
          'json',
          '--report-path',
          reportFile,
          '--redact',
          '--exit-code',
          '0'
        ],
        { encoding: 'utf8', timeout: 20000 }
      );
      if (existsSync(reportFile)) {
        const raw = readFileSync(reportFile, 'utf8').trim();
        if (raw) {
          const parsed = JSON.parse(raw) as Array<{
            RuleID?: string;
            File?: string;
            Commit?: string;
            StartLine?: number;
          }>;
          for (const item of parsed) {
            findings.push({
              terminal: term.id,
              source: 'gitleaks_git',
              ruleId: item.RuleID ?? 'unknown-rule',
              classification: 'TEST_LITERAL_API_KEY',
              file: item.File ?? 'unknown',
              commitShort: (item.Commit ?? '').slice(0, 8),
              line: item.StartLine ?? 0,
              blockingPublish: true,
              remediation:
                'Literal permanece no histórico de commits; rotacionar credencial sintética/de teste e substituir em novo branch limpo apenas se publicação futura exigir reempacotamento autorizado.'
            });
          }
        }
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  findings.push(...scanHistoricalSyntheticCredentials(term));

  const runtimeCandidates = [
    resolve(term.repoRoot, '.runtime/logs/core-zero.log'),
    resolve(term.repoRoot, 'apps/backoffice/data/igaming-core-pam.db-wal'),
    resolve(term.repoRoot, 'data/payments-runtime.sqlite-wal'),
    resolve(term.repoRoot, 'data/payments-runtime.log')
  ];
  const runtimeArtifactsScanned: Array<{ file: string; bytes: number; findingsCount: number }> = [];
  for (const f of runtimeCandidates) {
    if (!existsSync(f)) continue;
    const text = readFileSync(f).toString('latin1');
    let count = 0;
    for (const rule of RUNTIME_SECRET_REGEXES) {
      const m = text.match(rule.rx);
      if (m && m.length > 0) {
        count += m.length;
        findings.push({
          terminal: term.id,
          source: 'runtime_artifact',
          ruleId: rule.ruleId,
          classification: 'RUNTIME_EXPOSURE',
          file: f,
          commitShort: 'working-tree',
          line: 0,
          blockingPublish: false,
          remediation: 'Arquivo de runtime gitignorado; validar redação em logger/storage local.'
        });
      }
    }
    runtimeArtifactsScanned.push({ file: f, bytes: Buffer.byteLength(text, 'latin1'), findingsCount: count });
  }

  return {
    terminal: term.id,
    repoRoot: term.repoRoot,
    baseRange: range,
    gitleaksAvailable,
    findings,
    runtimeArtifactsScanned,
    publishStatus: findings.some((x) => x.blockingPublish) ? 'BLOCKED_HISTORICAL_SECRET' : 'CLEAR'
  };
}
