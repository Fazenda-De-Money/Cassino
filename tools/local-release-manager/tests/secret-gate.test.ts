import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveReleaseManagerConfig } from '../config.js';
import {
  classifyHistoricalFinding,
  computeHistoricalGateStatus
} from '../secret-classifier.js';
import {
  inspectFilePathExposure,
  runRepoSecretGuard,
  scanLinesForExposures
} from '../secret-guard.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Security Gates, Prevenção Local e Simulação Descartável (Missão 09D)', () => {
  it('aplica a taxonomia de 7 classes e o Release Gate de 5 estados diferenciando working tree vs histórico', () => {
    expect(
      classifyHistoricalFinding({
        terminal: 'T1',
        source: 'gitleaks_git',
        ruleId: 'generic-api-key',
        file: 'fixtures/integration/game-engine-two-phase.json',
        commitShort: '9c996aa4',
        stillInHead: true
      }).classification
    ).toBe('FIXTURE');

    expect(
      classifyHistoricalFinding({
        terminal: 'T3',
        source: 'git_history_credential_pattern',
        ruleId: 'historical-removed-literal-credential',
        file: 'apps/backoffice/src/app/login/page.tsx',
        commitShort: 'pre-dbd3e0d',
        stillInHead: false
      }).classification
    ).toBe('SYNTHETIC');

    expect(
      classifyHistoricalFinding({
        terminal: 'T4',
        source: 'gitleaks_git',
        ruleId: 'generic-api-key',
        file: 'tests/integration/webhook-idempotency.test.ts',
        commitShort: '91fed1a2',
        stillInHead: false
      }).classification
    ).toBe('FALSE_POSITIVE');

    expect(
      computeHistoricalGateStatus({
        gitleaksAvailable: false,
        workingTreeClean: true,
        classifications: [],
        inHeadCount: 0
      }).gateStatus
    ).toBe('BLOCKED_UNVERIFIED_HISTORY');

    expect(
      computeHistoricalGateStatus({
        gitleaksAvailable: true,
        workingTreeClean: true,
        classifications: ['SYNTHETIC'],
        inHeadCount: 0
      })
    ).toEqual({ gateStatus: 'BLOCKED_HISTORICAL_SECRET', fullHistoryClean: false });

    expect(
      computeHistoricalGateStatus({
        gitleaksAvailable: true,
        workingTreeClean: true,
        classifications: ['FALSE_POSITIVE'],
        inHeadCount: 0
      })
    ).toEqual({ gateStatus: 'REVIEW_REQUIRED', fullHistoryClean: false });

    expect(
      computeHistoricalGateStatus({
        gitleaksAvailable: true,
        workingTreeClean: true,
        classifications: [],
        inHeadCount: 0
      })
    ).toEqual({ gateStatus: 'CLEAN', fullHistoryClean: true });
  });

  it('detecta todas as 10 categorias de exposição em arquivos/conteúdo e mantém T4 limpo', () => {
    expect(inspectFilePathExposure('.env.local')?.category).toBe('ENV_FILE');
    expect(inspectFilePathExposure('data/runtime.sqlite-wal')?.category).toBe('SENSITIVE_WAL');
    expect(inspectFilePathExposure('backups/dump.sqlite')?.category).toBe('BACKUP_ARTIFACT');
    expect(inspectFilePathExposure('logs/server.log')?.category).toBe('CREDENTIALED_LOG');

    const synthJwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiJ0ZXN0In0', 'abcdefghijk123'].join('.');
    const synthSk = ['sk', 'live', 'demoplaceholder987654'].join('_');
    const synthPem = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
    const synthHex = 'a'.repeat(32);
    const urlCred = ['https://user', 'pass123@example.local/cb'].join(':');

    const dbPwdKey = ['db', 'password'].join('_');
    const authHdr = ['Authorization: Be', 'arer tokenvalor1234567890'].join('');

    const sample = [
      `const j = "${synthJwt}";`,
      `const k = "${synthSk}";`,
      `const p = "${synthPem}";`,
      `const server_seed = "${synthHex}";`,
      `const ${dbPwdKey} = "non_env_demo_value_99";`,
      `const u = "${urlCred}";`,
      `const l = "${authHdr}";`
    ].join('\n');

    const hits = scanLinesForExposures('src/demo.ts', sample);
    const categories = new Set(hits.map((h) => h.category));
    expect(categories.has('JWT_TOKEN')).toBe(true);
    expect(categories.has('API_KEY')).toBe(true);
    expect(categories.has('CRYPTO_PRIVATE_KEY')).toBe(true);
    expect(categories.has('SERVER_SEED')).toBe(true);
    expect(categories.has('PASSWORD_LITERAL')).toBe(true);
    expect(categories.has('URL_TOKEN')).toBe(true);
    expect(categories.has('CREDENTIALED_LOG')).toBe(true);

    const cfg = resolveReleaseManagerConfig();
    const repoCheck = runRepoSecretGuard(cfg.paymentsDir);
    expect(repoCheck.ok).toBe(true);
  });

  it('demonstra detecção e remediação em repositório descartável isolado em /tmp sem tocar repos reais', () => {
    const repoDir = makeTempDir('cz-disposable-remediation-');
    execFileSync('git', ['init', '-b', 'main', repoDir]);
    execFileSync('git', ['-C', repoDir, 'config', 'user.name', 'Test']);
    execFileSync('git', ['-C', repoDir, 'config', 'user.email', 'test@local']);

    const secretFile = resolve(repoDir, 'config.ts');
    const syntheticKey = ['sk', 'live', 'disposabletestvalue1234'].join('_');
    writeFileSync(secretFile, `export const demoKey = '${syntheticKey}';\n`);
    execFileSync('git', ['-C', repoDir, 'add', 'config.ts']);
    execFileSync('git', ['-C', repoDir, 'commit', '-m', 'add synthetic leak']);

    const infectedCheck = runRepoSecretGuard(repoDir);
    expect(infectedCheck.ok).toBe(false);
    expect(infectedCheck.violations[0]?.category).toBe('API_KEY');

    // Simula criação de árvore saneada limpa sem reescrever histórico da branch suja original
    const cleanBranchDir = makeTempDir('cz-disposable-clean-');
    execFileSync('git', ['init', '-b', 'clean-release', cleanBranchDir]);
    execFileSync('git', ['-C', cleanBranchDir, 'config', 'user.name', 'Test']);
    execFileSync('git', ['-C', cleanBranchDir, 'config', 'user.email', 'test@local']);
    writeFileSync(
      resolve(cleanBranchDir, 'config.ts'),
      `export const demoKey = process.env.DEMO_KEY ?? '';\n`
    );
    execFileSync('git', ['-C', cleanBranchDir, 'add', 'config.ts']);
    execFileSync('git', ['-C', cleanBranchDir, 'commit', '-m', 'clean release baseline']);

    const cleanCheck = runRepoSecretGuard(cleanBranchDir);
    expect(cleanCheck.ok).toBe(true);
    expect(existsSync(repoDir)).toBe(true);
  });
});
