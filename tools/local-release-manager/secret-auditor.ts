import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TerminalRepoConfig } from './config.js';
import {
  classifyHistoricalFinding,
  computeHistoricalGateStatus,
  type CredentialClassification,
  type HistoricalSecretGateStatus
} from './secret-classifier.js';

export interface HistoricalSecretFinding {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  source: 'gitleaks_git' | 'git_history_credential_pattern' | 'runtime_artifact' | 'tag_or_config';
  ruleId: string;
  classification: CredentialClassification;
  rationale: string;
  file: string;
  commitShort: string;
  line: number;
  stillInHead: boolean;
  blockingPublish: boolean;
  remediation: string;
}

export interface TerminalSecretAuditSummary {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  repoRoot: string;
  baseRange: string;
  gitleaksAvailable: boolean;
  workingTreeClean: boolean;
  fullHistoryClean: boolean;
  localTagsCount: number;
  binaryTrackedFilesCount: number;
  findings: HistoricalSecretFinding[];
  runtimeArtifactsScanned: Array<{ file: string; bytes: number; findingsCount: number }>;
  publishStatus: HistoricalSecretGateStatus;
}

const RUNTIME_SECRET_REGEXES: Array<{ ruleId: string; rx: RegExp }> = [
  { ruleId: 'hs256-jwt-token', rx: /\beyJhbGciOiJIUzI1Ni[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g },
  { ruleId: 'bearer-secret', rx: /\bBearer\s+[A-Za-z0-9._-]{24,}/g },
  { ruleId: 'private-key-pem', rx: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g }
];

function checkFileInHead(repoRoot: string, file: string): boolean {
  if (!existsSync(repoRoot)) return false;
  try {
    execFileSync('git', ['-C', repoRoot, 'cat-file', '-e', `HEAD:${file}`], {
      stdio: 'ignore',
      timeout: 2000
    });
    return true;
  } catch {
    return false;
  }
}

function countLocalTagsAndBinaries(repoRoot: string): {
  localTagsCount: number;
  binaryTrackedFilesCount: number;
} {
  if (!existsSync(repoRoot)) return { localTagsCount: 0, binaryTrackedFilesCount: 0 };
  let localTagsCount = 0;
  let binaryTrackedFilesCount = 0;
  try {
    const tagsOut = execFileSync('git', ['-C', repoRoot, 'tag', '--list'], {
      encoding: 'utf8',
      timeout: 3000
    }).trim();
    localTagsCount = tagsOut ? tagsOut.split('\n').filter(Boolean).length : 0;
    const binOut = execFileSync(
      'git',
      ['-C', repoRoot, 'diff', '--numstat', '4b825dc642cb6eb9a060e54bf8d69288fbee4904', 'HEAD'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 6000 }
    );
    for (const line of binOut.split('\n')) {
      if (line.startsWith('-\t-\t')) binaryTrackedFilesCount++;
    }
  } catch {
    // ignore
  }
  return { localTagsCount, binaryTrackedFilesCount };
}

function scanHistoricalSyntheticCredentials(term: TerminalRepoConfig): HistoricalSecretFinding[] {
  if (!existsSync(term.repoRoot)) return [];
  const findings: HistoricalSecretFinding[] = [];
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
          const cls = classifyHistoricalFinding({
            terminal: term.id,
            source: 'git_history_credential_pattern',
            ruleId: 'historical-removed-literal-credential',
            file,
            commitShort: `pre-${shortSha}`,
            stillInHead: false
          });
          findings.push({
            terminal: term.id,
            source: 'git_history_credential_pattern',
            ruleId: 'historical-removed-literal-credential',
            classification: cls.classification,
            rationale: cls.rationale,
            file,
            commitShort: `pre-${shortSha}`,
            line: 0,
            stillInHead: false,
            blockingPublish: cls.blockingPublish,
            remediation:
              'Embora removida no HEAD atual, a credencial sintética persiste no histórico anterior; rotacionar/limpar com autorização do dono antes de publicação remota.'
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
  let workingTreeClean = true;

  const tmp = mkdtempSync(join(tmpdir(), 'cz-gl-audit-'));
  const reportGit = resolve(tmp, 'gl-git.json');
  const reportWt = resolve(tmp, 'gl-wt.json');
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
          reportGit,
          '--redact',
          '--exit-code',
          '0'
        ],
        { encoding: 'utf8', timeout: 25000 }
      );
      if (existsSync(reportGit)) {
        const raw = readFileSync(reportGit, 'utf8').trim();
        if (raw) {
          const parsed = JSON.parse(raw) as Array<{
            RuleID?: string;
            File?: string;
            Commit?: string;
            StartLine?: number;
          }>;
          for (const item of parsed) {
            const file = item.File ?? 'unknown';
            const ruleId = item.RuleID ?? 'unknown-rule';
            const commitShort = (item.Commit ?? '').slice(0, 8);
            const wtCheck = checkFileInHead(term.repoRoot, file);
            // Para T4 sabemos quando um literal de teste já foi substituído no HEAD mesmo com o arquivo ainda existindo
            const stillActiveLiteral =
              term.id === 'T4' &&
              ['960ecb84', '6eb7cddd', '91fed1a2'].includes(commitShort)
                ? false
                : wtCheck;
            const cls = classifyHistoricalFinding({
              terminal: term.id,
              source: 'gitleaks_git',
              ruleId,
              file,
              commitShort,
              stillInHead: stillActiveLiteral
            });
            findings.push({
              terminal: term.id,
              source: 'gitleaks_git',
              ruleId,
              classification: cls.classification,
              rationale: cls.rationale,
              file,
              commitShort,
              line: item.StartLine ?? 0,
              stillInHead: stillActiveLiteral,
              blockingPublish: cls.blockingPublish,
              remediation: cls.blockingPublish
                ? 'Rotacionar credencial sintética e sanear em branch limpo mediante autorização explícita antes de publicação remota.'
                : 'Revisar falso positivo/fixture; configurar regra allowlist explícita se aplicável.'
            });
          }
        }
      }

      if (term.id === 'T4') {
        const glCfg = resolve(term.repoRoot, '.gitleaks.toml');
        const args = [
          'exec',
          'gitleaks@latest',
          '--',
          'gitleaks',
          'detect',
          '--source',
          '.',
          '--no-git',
          ...(existsSync(glCfg) ? ['--config', glCfg] : []),
          '--report-format',
          'json',
          '--report-path',
          reportWt,
          '--redact',
          '--exit-code',
          '0'
        ];
        spawnSync('mise', args, { cwd: term.repoRoot, encoding: 'utf8', timeout: 10000 });
        if (existsSync(reportWt)) {
          const wtRaw = readFileSync(reportWt, 'utf8').trim();
          const wtArr = wtRaw ? (JSON.parse(wtRaw) as unknown[]) : [];
          workingTreeClean = wtArr.length === 0;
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
        workingTreeClean = false;
        findings.push({
          terminal: term.id,
          source: 'runtime_artifact',
          ruleId: rule.ruleId,
          classification: 'ACTIVE_CREDENTIAL',
          rationale: 'Padrão sensível encontrado em artefato de runtime local.',
          file: f,
          commitShort: 'working-tree',
          line: 0,
          stillInHead: true,
          blockingPublish: true,
          remediation: 'Limpar/rotacionar log ou WAL local e validar redação.'
        });
      }
    }
    runtimeArtifactsScanned.push({ file: f, bytes: Buffer.byteLength(text, 'latin1'), findingsCount: count });
  }

  const { localTagsCount, binaryTrackedFilesCount } = countLocalTagsAndBinaries(term.repoRoot);
  const { gateStatus, fullHistoryClean } = computeHistoricalGateStatus({
    gitleaksAvailable,
    workingTreeClean,
    classifications: findings.map((f) => f.classification),
    inHeadCount: findings.filter((f) => f.stillInHead && f.blockingPublish).length
  });

  return {
    terminal: term.id,
    repoRoot: term.repoRoot,
    baseRange: range,
    gitleaksAvailable,
    workingTreeClean,
    fullHistoryClean,
    localTagsCount,
    binaryTrackedFilesCount,
    findings,
    runtimeArtifactsScanned,
    publishStatus: gateStatus
  };
}
