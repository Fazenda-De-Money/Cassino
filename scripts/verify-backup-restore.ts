import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { createSignedBackup, verifyAndRestoreBackup } from '../src/security/backup.js';
import { loadConfig } from '../src/security/config.js';

async function main(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'core-zero-backup-'));
  const dbPath = join(dir, 'source.sqlite');
  const backupPath = join(dir, 'backup.sqlite');
  const manifestPath = join(dir, 'backup.manifest.json');
  const restorePath = join(dir, 'restored.sqlite');

  const ctx = await buildApp({
    config: loadConfig({ ...process.env, NODE_ENV: 'test', LEDGER_MODE: 'local_unit_only', DB_PATH: dbPath })
  });
  try {
    const user = ctx.auth.register({
      email: 'backup@core-zero.local',
      password: 'StrongSimPassword!2026',
      correlationId: 'verify_backup_1'
    });

    await ctx.payments.createIntent({
      userId: user.id,
      provider: 'mock',
      amountMinor: 15000,
      idempotencyKey: 'backup_op_1',
      correlationId: 'verify_backup_op1',
      simulationMode: 'immediate_confirm'
    });

    const created = await createSignedBackup({
      db: ctx.db,
      destPath: backupPath,
      manifestPath,
      secrets: ctx.secrets
    });

    const restored = await verifyAndRestoreBackup({
      backupPath: created.backupPath,
      manifestPath: created.manifestPath,
      restoreTargetPath: restorePath,
      secrets: ctx.secrets
    });

    assert.equal(restored.integrityOk, true);
    assert.equal(restored.ledgerInvariantsOk, true);
    assert.equal(restored.violations.length, 0);

    // Teste de detecção de adulteração no manifesto
    const tamperedManifestPath = join(dir, 'tampered.manifest.json');
    const tampered = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    tampered.sha256 = '0'.repeat(64);
    writeFileSync(tamperedManifestPath, JSON.stringify(tampered), 'utf8');

    let tamperingDetected = false;
    try {
      await verifyAndRestoreBackup({
        backupPath,
        manifestPath: tamperedManifestPath,
        restoreTargetPath: join(dir, 'should-not-exist.sqlite'),
        secrets: ctx.secrets
      });
    } catch {
      tamperingDetected = true;
    }
    assert.equal(tamperingDetected, true, 'Adulteração do manifesto deveria ser detectada');

    console.log(
      JSON.stringify(
        {
          ok: true,
          integrityOk: restored.integrityOk,
          ledgerInvariantsOk: restored.ledgerInvariantsOk,
          tamperingDetected,
          sha256: created.manifest.sha256
        },
        null,
        2
      )
    );
  } finally {
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

void main();
