import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { backup as sqliteBackup } from 'node:sqlite';
import { z } from 'zod';
import { verifyLedgerInvariants } from '../core/ledger.js';
import { openDatabase, type SqliteDatabase } from '../db/client.js';
import type { SecretsManager } from './secrets.js';

const BackupManifestSchema = z.object({
  version: z.literal(1),
  createdAt: z.string().min(1),
  backupFile: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
  hmacKid: z.string().min(1),
  hmacSha256: z.string().regex(/^[0-9a-f]{64}$/i)
});

export type BackupManifest = z.infer<typeof BackupManifestSchema>;

export class BackupSecurityError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'BackupSecurityError';
  }
}

export function resolveSafeBackupPath(rawPath: string, allowedBaseDir?: string): string {
  if (!rawPath || rawPath.includes('\0') || /(^|[\\/])\.\.([\\/]|$)/.test(rawPath)) {
    throw new BackupSecurityError(
      'INVALID_BACKUP_PATH',
      `Path traversal ou caminho inválido recusado: '${rawPath}'`
    );
  }
  const resolved = allowedBaseDir ? resolve(allowedBaseDir, rawPath) : resolve(rawPath);
  if (allowedBaseDir) {
    const base = resolve(allowedBaseDir);
    const rel = relative(base, resolved);
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
      throw new BackupSecurityError(
        'INVALID_BACKUP_PATH',
        `Caminho '${rawPath}' escapa do diretório autorizado de backups`
      );
    }
  }
  return resolved;
}

function assertNoSecretsInManifest(rawText: string, secrets: SecretsManager, kid: string): void {
  const keys = secrets.getVerifiableKeys('backup_hmac', kid);
  for (const k of keys) {
    if (k.value.length >= 8 && rawText.includes(k.value)) {
      throw new BackupSecurityError(
        'SECRET_IN_BACKUP_ARTIFACT',
        'Segredo em claro detectado no manifesto de backup'
      );
    }
  }
}

function computeFileSha256(filePath: string): { sha256: string; sizeBytes: number } {
  const bytes = readFileSync(filePath);
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    sizeBytes: bytes.length
  };
}

function manifestSigningString(data: Omit<BackupManifest, 'hmacSha256'>): string {
  return `${data.version}:${data.createdAt}:${data.backupFile}:${data.sizeBytes}:${data.sha256}:${data.hmacKid}`;
}

export async function createSignedBackup(params: {
  db: SqliteDatabase;
  destPath: string;
  manifestPath?: string;
  allowedBaseDir?: string;
  secrets: SecretsManager;
}): Promise<{ backupPath: string; manifestPath: string; manifest: BackupManifest; modeOctal: string }> {
  const backupPath = resolveSafeBackupPath(params.destPath, params.allowedBaseDir);
  const manifestPath = params.manifestPath
    ? resolveSafeBackupPath(params.manifestPath, params.allowedBaseDir)
    : `${backupPath}.manifest.json`;

  mkdirSync(dirname(backupPath), { recursive: true });
  mkdirSync(dirname(manifestPath), { recursive: true });

  await sqliteBackup(params.db, backupPath);
  chmodSync(backupPath, 0o600);

  const { sha256, sizeBytes } = computeFileSha256(backupPath);
  const { kid, value } = params.secrets.getActiveKey('backup_hmac');
  const createdAt = new Date().toISOString();
  const unsigned: Omit<BackupManifest, 'hmacSha256'> = {
    version: 1,
    createdAt,
    backupFile: backupPath,
    sizeBytes,
    sha256,
    hmacKid: kid
  };
  const hmacSha256 = createHmac('sha256', value)
    .update(manifestSigningString(unsigned), 'utf8')
    .digest('hex');

  const manifest: BackupManifest = { ...unsigned, hmacSha256 };
  const serialized = JSON.stringify(manifest, null, 2);
  assertNoSecretsInManifest(serialized, params.secrets, kid);
  writeFileSync(manifestPath, serialized, { encoding: 'utf8', mode: 0o600 });
  chmodSync(manifestPath, 0o600);

  const modeOctal = (statSync(backupPath).mode & 0o777).toString(8).padStart(4, '0');
  return { backupPath, manifestPath, manifest, modeOctal };
}

export async function verifyAndRestoreBackup(params: {
  backupPath: string;
  manifestPath: string;
  restoreTargetPath: string;
  allowedBaseDir?: string;
  activeDbPath?: string;
  enforceStrictPermissions?: boolean;
  secrets: SecretsManager;
}): Promise<{
  integrityOk: boolean;
  ledgerInvariantsOk: boolean;
  violations: string[];
  restoredPath: string;
}> {
  const backupPath = resolveSafeBackupPath(params.backupPath, params.allowedBaseDir);
  const manifestPath = resolveSafeBackupPath(params.manifestPath, params.allowedBaseDir);
  const restoreTargetPath = resolveSafeBackupPath(params.restoreTargetPath, params.allowedBaseDir);

  if (
    params.activeDbPath &&
    resolve(params.activeDbPath) === restoreTargetPath
  ) {
    throw new BackupSecurityError(
      'ACTIVE_DB_RESTORE_FORBIDDEN',
      'Restauração direta sobre o banco de dados ativo é expressamente proibida'
    );
  }
  if (existsSync(restoreTargetPath)) {
    throw new BackupSecurityError(
      'ACTIVE_DB_RESTORE_FORBIDDEN',
      `Destino de restauração '${restoreTargetPath}' já existe; restaure apenas em caminho isolado novo`
    );
  }

  let rawManifestText: string;
  let parsedJson: unknown;
  try {
    rawManifestText = readFileSync(manifestPath, 'utf8');
    parsedJson = JSON.parse(rawManifestText) as unknown;
  } catch (error) {
    throw new BackupSecurityError(
      'INCOMPLETE_OR_INVALID_MANIFEST',
      `Manifesto de backup incompleto ou inválido: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  const parsedManifest = BackupManifestSchema.safeParse(parsedJson);
  if (!parsedManifest.success) {
    throw new BackupSecurityError(
      'INCOMPLETE_OR_INVALID_MANIFEST',
      'Campos obrigatórios ausentes ou inválidos no manifesto de backup'
    );
  }
  const manifest = parsedManifest.data;

  assertNoSecretsInManifest(rawManifestText, params.secrets, manifest.hmacKid);

  const candidates = params.secrets.getVerifiableKeys('backup_hmac', manifest.hmacKid);
  if (candidates.length === 0) {
    throw new Error(`Chave de manifesto '${manifest.hmacKid}' desconhecida ou revogada`);
  }

  const unsigned: Omit<BackupManifest, 'hmacSha256'> = {
    version: manifest.version,
    createdAt: manifest.createdAt,
    backupFile: manifest.backupFile,
    sizeBytes: manifest.sizeBytes,
    sha256: manifest.sha256,
    hmacKid: manifest.hmacKid
  };
  const providedSig = Buffer.from(manifest.hmacSha256, 'hex');
  const sigMatch = candidates.some((c) => {
    const expected = Buffer.from(
      createHmac('sha256', c.value).update(manifestSigningString(unsigned), 'utf8').digest('hex'),
      'hex'
    );
    return providedSig.length === expected.length && timingSafeEqual(providedSig, expected);
  });

  if (!sigMatch) {
    throw new Error('Falha na verificação HMAC do manifesto de backup');
  }

  if (params.enforceStrictPermissions !== false) {
    const backupMode = statSync(backupPath).mode & 0o777;
    if ((backupMode & 0o077) !== 0) {
      throw new BackupSecurityError(
        'INSECURE_BACKUP_PERMISSIONS',
        `Permissões inseguras (${backupMode.toString(8)}) no backup; exigido 0600 sem acesso para grupo/outros`
      );
    }
  }

  const actual = computeFileSha256(backupPath);
  const actualShaBuf = Buffer.from(actual.sha256, 'hex');
  const manifestShaBuf = Buffer.from(manifest.sha256, 'hex');
  const shaMatch =
    actualShaBuf.length === manifestShaBuf.length && timingSafeEqual(actualShaBuf, manifestShaBuf);
  if (!shaMatch || actual.sizeBytes !== manifest.sizeBytes) {
    throw new Error('Divergência de hash SHA-256 ou tamanho no arquivo de backup');
  }

  const backupDb = openDatabase(backupPath);
  try {
    const pragmaRow = backupDb.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    const integrityOk = pragmaRow?.integrity_check === 'ok';
    if (!integrityOk) {
      throw new Error(`PRAGMA integrity_check falhou: ${String(pragmaRow?.integrity_check)}`);
    }
    mkdirSync(dirname(restoreTargetPath), { recursive: true });
    await sqliteBackup(backupDb, restoreTargetPath);
    chmodSync(restoreTargetPath, 0o600);
  } catch (error) {
    rmSync(restoreTargetPath, { force: true });
    throw error;
  } finally {
    backupDb.close();
  }

  const restoredDb = openDatabase(restoreTargetPath);
  try {
    const pragmaRow = restoredDb.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    const integrityOk = pragmaRow?.integrity_check === 'ok';
    const inv = verifyLedgerInvariants(restoredDb);
    if (!integrityOk || !inv.ok) {
      rmSync(restoreTargetPath, { force: true });
    }
    return {
      integrityOk,
      ledgerInvariantsOk: inv.ok,
      violations: inv.violations,
      restoredPath: restoreTargetPath
    };
  } finally {
    restoredDb.close();
  }
}
