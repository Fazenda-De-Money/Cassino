import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createSignedBackup, verifyAndRestoreBackup } from '../../src/security/backup.js';

describe('Integration: Backup Assinado & Restauração Verificada', () => {
  it('cria backup online assinado, detecta adulteração e restaura com invariantes íntegras', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'core-zero-test-bkp-'));
    const dbPath = join(dir, 'main.sqlite');
    const bkpPath = join(dir, 'main.backup.sqlite');
    const manifestPath = join(dir, 'main.backup.manifest.json');
    const restorePath = join(dir, 'restored.sqlite');

    const ctx = await buildApp({ dbPath });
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

      const created = await createSignedBackup({
        db: ctx.db,
        destPath: bkpPath,
        manifestPath,
        secrets: ctx.secrets
      });

      const restored = await verifyAndRestoreBackup({
        backupPath: created.backupPath,
        manifestPath: created.manifestPath,
        restoreTargetPath: restorePath,
        secrets: ctx.secrets
      });
      expect(restored.integrityOk).toBe(true);
      expect(restored.ledgerInvariantsOk).toBe(true);
      expect(restored.violations).toEqual([]);

      // Adulterar manifesto deve falhar verificação HMAC
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
      manifest.sizeBytes = 12345;
      const badManifest = join(dir, 'bad.manifest.json');
      writeFileSync(badManifest, JSON.stringify(manifest), 'utf8');

      await expect(
        verifyAndRestoreBackup({
          backupPath: bkpPath,
          manifestPath: badManifest,
          restoreTargetPath: join(dir, 'fail.sqlite'),
          secrets: ctx.secrets
        })
      ).rejects.toThrow(/HMAC/);
    } finally {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
