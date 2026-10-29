import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type GuardExposureCategory =
  | 'JWT_TOKEN'
  | 'API_KEY'
  | 'PASSWORD_LITERAL'
  | 'CRYPTO_PRIVATE_KEY'
  | 'SERVER_SEED'
  | 'ENV_FILE'
  | 'SENSITIVE_WAL'
  | 'BACKUP_ARTIFACT'
  | 'URL_TOKEN'
  | 'CREDENTIALED_LOG';

export interface GuardViolation {
  category: GuardExposureCategory;
  file: string;
  line: number;
  rule: string;
  detail: string;
}

const CONTENT_PATTERNS: Array<{
  category: GuardExposureCategory;
  rule: string;
  rx: RegExp;
  detail: string;
}> = [
  {
    category: 'CRYPTO_PRIVATE_KEY',
    rule: 'pem-private-key',
    rx: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
    detail: 'Chave privada criptográfica PEM detectada em conteúdo rastreado.'
  },
  {
    category: 'JWT_TOKEN',
    rule: 'jwt-literal',
    rx: /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{10,}\b/,
    detail: 'Token JWT completo detectado; substitua por geração dinâmica em runtime/teste.'
  },
  {
    category: 'API_KEY',
    rule: 'provider-or-gh-key',
    rx: /\b(?:sk_live|sk_test|pk_live|ghp|gho|ghu|ghs)_[A-Za-z0-9]{16,}\b/,
    detail: 'Padrão explícito de chave de API detectado.'
  },
  {
    category: 'URL_TOKEN',
    rule: 'url-embedded-auth-or-token',
    rx: /\bhttps?:\/\/[^/\s:@]{2,}:[^/\s@]{4,}@|\?(?:access_token|api_key|secret|token)=[A-Za-z0-9._-]{12,}/i,
    detail: 'Credencial ou token embutido em URL.'
  },
  {
    category: 'SERVER_SEED',
    rule: 'hex-server-seed-literal',
    rx: /(?:server_?seed|SEED_SECRET)\s*[:=]\s*['"`][0-9a-f]{32,}['"`]/i,
    detail: 'Server seed hexadecimal literal detectado em código/configuração.'
  },
  {
    category: 'PASSWORD_LITERAL',
    rule: 'hardcoded-non-sim-password',
    rx: /\b(?:db_password|admin_password|root_password)\s*[:=]\s*['"`](?!sim_only_|StrongPassword|\$\{|process\.env)[^'"`\s]{8,}['"`]/i,
    detail: 'Possível senha literal hardcoded fora de variáveis de ambiente.'
  },
  {
    category: 'CREDENTIALED_LOG',
    rule: 'credential-in-log',
    rx: /(?:Authorization:\s*Bearer\s+[A-Za-z0-9._-]{16,}|x-api-key[:=]\s*(?!\[REDACTED\])[A-Za-z0-9._-]{16,})/i,
    detail: 'Cabeçalho sensível sem redação encontrado.'
  }
];

export function inspectFilePathExposure(relPath: string): GuardViolation | null {
  const norm = relPath.replaceAll('\\', '/');
  if (/(?:^|\/)\.env(?:\.local|\.production|\.staging)?$/.test(norm)) {
    return {
      category: 'ENV_FILE',
      file: relPath,
      line: 0,
      rule: 'tracked-env-file',
      detail: 'Arquivo .env real não pode ser rastreado ou commitado.'
    };
  }
  if (/(?:^|\/)backups\/.*\.(?:sqlite|db|bak|json|dump)$/i.test(norm) || /\.backup$/i.test(norm)) {
    return {
      category: 'BACKUP_ARTIFACT',
      file: relPath,
      line: 0,
      rule: 'tracked-backup-artifact',
      detail: 'Artefato de backup não deve ser exposto em repositório Git.'
    };
  }
  if (/(?:-wal|\.wal|-shm|\.sqlite|\.db)$/i.test(norm) && !norm.endsWith('schema.sql')) {
    return {
      category: 'SENSITIVE_WAL',
      file: relPath,
      line: 0,
      rule: 'tracked-sqlite-or-wal',
      detail: 'Arquivo SQLite/WAL local nunca deve ser versionado no Git.'
    };
  }
  if (/\.log$/i.test(norm)) {
    return {
      category: 'CREDENTIALED_LOG',
      file: relPath,
      line: 0,
      rule: 'tracked-log-file',
      detail: 'Arquivo de log local não pode ser versionado.'
    };
  }
  return null;
}

export function scanLinesForExposures(relPath: string, content: string): GuardViolation[] {
  const pathHit = inspectFilePathExposure(relPath);
  const violations: GuardViolation[] = pathHit ? [pathHit] : [];

  // Evita auto-disparo nas regras declaradas pelo próprio guard ou arquivos de documentação descritiva
  if (
    relPath.endsWith('secret-guard.ts') ||
    relPath.startsWith('docs/') ||
    relPath.endsWith('.gitleaks.toml')
  ) {
    return violations;
  }

  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (
      line.includes('sim_only_') ||
      line.includes('[REDACTED]') ||
      (relPath.endsWith('.test.ts') &&
        (line.includes('user:pass@127.0.0.1') || line.includes('secret-demo-')))
    ) {
      continue;
    }
    for (const pat of CONTENT_PATTERNS) {
      if (pat.rx.test(line)) {
        violations.push({
          category: pat.category,
          file: relPath,
          line: i + 1,
          rule: pat.rule,
          detail: pat.detail
        });
      }
    }
  }
  return violations;
}

export function runRepoSecretGuard(repoRoot: string): {
  ok: boolean;
  filesScanned: number;
  violations: GuardViolation[];
} {
  const filesOut = execFileSync('git', ['-C', repoRoot, 'ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
    timeout: 6000
  }).trim();
  const relFiles = filesOut ? filesOut.split('\n').filter(Boolean) : [];
  const violations: GuardViolation[] = [];

  for (const rel of relFiles) {
    const abs = resolve(repoRoot, rel);
    if (!existsSync(abs)) continue;
    const pathHit = inspectFilePathExposure(rel);
    if (pathHit) violations.push(pathHit);
    if (rel.endsWith('.bundle') || rel.endsWith('.png') || rel.endsWith('.jpg') || rel.endsWith('.gz')) {
      continue;
    }
    try {
      const content = readFileSync(abs, 'utf8');
      for (const v of scanLinesForExposures(rel, content)) {
        if (v.line > 0) violations.push(v);
      }
    } catch {
      // ignora binário não UTF-8
    }
  }

  return {
    ok: violations.length === 0,
    filesScanned: relFiles.length,
    violations
  };
}
