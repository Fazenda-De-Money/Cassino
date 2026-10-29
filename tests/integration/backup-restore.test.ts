import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import {
  BackupSecurityError,
  createSignedBackup,
  verifyAndRestoreBackup
} from '../../src/security/backup.js';

describe('Integration: Backup Assinado & Restauração Endurecida (Seção 14)', () => {
  it('cobre criação local, SHA-256+HMAC, permissões 0600, arquivo incompleto/corrompido, path traversal, proteção do banco ativo e zero segredos', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'core-zero-test-bkp-'));
    const dbPath = join(dir, 'main.sqlite');
    const bkpPath = join(dir, 'main.backup.sqlite');
    const manifestPath = join(dir, 'main.backup.manifest.json');
    const restorePath = join(dir, 'restored.sqlite');
    const testHmacSecret = 'sim_only_bkp_hmac_secret_2026_verify';

    const ctx = await buildApp({
      dbPath,
      secretOverrides: { backup_hmac: testHmacSecret }
    });
    try {
      const user = ctx.auth.register({
        email: 'bkp-int@core-zero.local',
        password: 'StrongSimPassword!2026',
        correlationId: 'bkp_int_1'
      });
      await ctx.payments.createIntent({
        userId: user.id,
        provider: 'mock',
        amountMinor: 5000,
        idempotencyKey: 'bkp_int_op',
        correlationId: 'bkp_int_2',
        simulationMode: 'immediate_confirm'
      });

      // 1. Backup local + permissões 0600 + ausência de segredos
      const created = await createSignedBackup({
        db: ctx.db,
        destPath: bkpPath,
        manifestPath,
        allowedBaseDir: dir,
        secrets: ctx.secrets
      });
      expect(created.modeOctal).toBe('0600');
      expect(statSync(created.manifestPath).mode & 0o077).toBe(0);
      expect(readFileSync(created.manifestPath, 'utf8')).not.toContain(testHmacSecret);

      // 2. Restauração em banco isolado + recusa em sobrescrever banco ativo
      await expect(
        verifyAndRestoreBackup({
          backupPath: created.backupPath,
          manifestPath: created.manifestPath,
          restoreTargetPath: dbPath,
          activeDbPath: dbPath,
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/ativa|ativo|existe/i);

      const restored = await verifyAndRestoreBackup({
        backupPath: created.backupPath,
        manifestPath: created.manifestPath,
        restoreTargetPath: restorePath,
        allowedBaseDir: dir,
        activeDbPath: dbPath,
        secrets: ctx.secrets
      });
      expect(restored.integrityOk).toBe(true);
      expect(restored.ledgerInvariantsOk).toBe(true);
      expect(restored.violations).toEqual([]);
      expect(statSync(restorePath).mode & 0o077).toBe(0);

      // 3. Path traversal bloqueado
      await expect(
        verifyAndRestoreBackup({
          backupPath: '../evil.sqlite',
          manifestPath: created.manifestPath,
          restoreTargetPath: join(dir, 'fail-trav.sqlite'),
          allowedBaseDir: dir,
          secrets: ctx.secrets
        })
      ).rejects.toBeInstanceOf(BackupSecurityError);

      // 4. Manifesto incompleto / truncado
      const incompleteManifest = join(dir, 'incomplete.manifest.json');
      writeFileSync(incompleteManifest, '{"version": 1, "sha256":', { mode: 0o600 });
      await expect(
        verifyAndRestoreBackup({
          backupPath: created.backupPath,
          manifestPath: incompleteManifest,
          restoreTargetPath: join(dir, 'fail-inc.sqlite'),
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/incompleto|inválido/i);

      // 5. Manifesto HMAC adulterado
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
      manifest.sizeBytes = 12345;
      const badManifest = join(dir, 'bad.manifest.json');
      writeFileSync(badManifest, JSON.stringify(manifest), { mode: 0o600 });
      await expect(
        verifyAndRestoreBackup({
          backupPath: bkpPath,
          manifestPath: badManifest,
          restoreTargetPath: join(dir, 'fail-hmac.sqlite'),
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/HMAC/);

      // 6. Arquivo de backup corrompido / truncado
      const corruptBkp = join(dir, 'corrupt.backup.sqlite');
      const rawBytes = Buffer.from(readFileSync(bkpPath));
      writeFileSync(corruptBkp, rawBytes.subarray(0, Math.floor(rawBytes.length / 2)), { mode: 0o600 });
      await expect(
        verifyAndRestoreBackup({
          backupPath: corruptBkp,
          manifestPath: created.manifestPath,
          restoreTargetPath: join(dir, 'fail-corrupt.sqlite'),
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/SHA-256|tamanho/i);
      expect(existsSync(join(dir, 'fail-corrupt.sqlite'))).toBe(false);

      // 7. Permissões inseguras no backup (0644) recusadas
      chmodSync(bkpPath, 0o644);
      await expect(
        verifyAndRestoreBackup({
          backupPath: bkpPath,
          manifestPath: created.manifestPath,
          restoreTargetPath: join(dir, 'fail-perm.sqlite'),
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/Permissões inseguras/i);
      chmodSync(bkpPath, 0o600);
    } finally {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
