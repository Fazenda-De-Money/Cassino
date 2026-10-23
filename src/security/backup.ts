import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { backup as sqliteBackup } from 'node:sqlite';
import { openDatabase, type SqliteDatabase } from '../db/client.js';
import type { SecretsManager } from './secrets.js';
import { verifyLedgerInvariants } from '../core/ledger.js';

export interface BackupManifest {
  version: 1;
  createdAt: string;
  backupFile: string;
  sizeBytes: number;
  sha256: string;
  hmacKid: string;
  hmacSha256: string;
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
  secrets: SecretsManager;
}): Promise<{ backupPath: string; manifestPath: string; manifest: BackupManifest }> {
  const backupPath = resolve(params.destPath);
  const manifestPath = resolve(params.manifestPath ?? `${backupPath}.manifest.json`);
  mkdirSync(dirname(backupPath), { recursive: true });
  mkdirSync(dirname(manifestPath), { recursive: true });

  await sqliteBackup(params.db, backupPath);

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
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  return { backupPath, manifestPath, manifest };
}

export async function verifyAndRestoreBackup(params: {
  backupPath: string;
  manifestPath: string;
  restoreTargetPath: string;
  secrets: SecretsManager;
}): Promise<{
  integrityOk: boolean;
  ledgerInvariantsOk: boolean;
  violations: string[];
  restoredPath: string;
}> {
  const backupPath = resolve(params.backupPath);
  const manifestPath = resolve(params.manifestPath);
  const restoreTargetPath = resolve(params.restoreTargetPath);

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BackupManifest;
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
    await sqliteBackup(backupDb, restoreTargetPath);
  } finally {
    backupDb.close();
  }

  const restoredDb = openDatabase(restoreTargetPath);
  try {
    const pragmaRow = restoredDb.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    const integrityOk = pragmaRow?.integrity_check === 'ok';
    const inv = verifyLedgerInvariants(restoredDb);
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
