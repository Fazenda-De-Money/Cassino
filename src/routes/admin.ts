import type { FastifyInstance } from 'fastify';
import { isAbsolute, relative, resolve } from 'node:path';
import { z } from 'zod';
import type { AuthService } from '../core/auth.js';
import { recordAuditLog } from '../core/audit.js';
import { verifyLedgerInvariants } from '../core/ledger.js';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRows } from '../db/client.js';
import type { FinancialCoreClient } from '../payments/financial-core/contracts.js';
import type { ReconciliationService } from '../payments/reconciliation.js';
import type { RiskEngine } from '../risk/engine.js';
import { createSignedBackup } from '../security/backup.js';
import type { AppConfig } from '../security/config.js';
import {
  buildReadinessSnapshot,
  type RuntimeMetricsTracker
} from '../security/runtime-metrics.js';
import type { SecretsManager } from '../security/secrets.js';
import type { WebhookWorker } from '../webhooks/worker.js';
import { requireAdminStepUp, requireAuth, requireRole } from './guards.js';

const RotateSecretSchema = z
  .object({
    scope: z.enum([
      'session_pepper',
      'admin_stepup',
      'backup_hmac',
      'webhook:mock',
      'webhook:synthetic_bank',
      'webhook:webhook_test'
    ]),
    newKid: z.string().min(2).max(32),
    newSecret: z.string().min(16).max(256).optional()
  })
  .strict();

const BackupBodySchema = z
  .object({
    destPath: z.string().min(3).max(256).optional()
  })
  .strict();

export function registerAdminRoutes(
  app: FastifyInstance,
  deps: {
    db: SqliteDatabase;
    auth: AuthService;
    risk: RiskEngine;
    secrets: SecretsManager;
    reconciliation: ReconciliationService;
    worker: WebhookWorker;
    config?: AppConfig;
    financialCoreClient?: FinancialCoreClient | null;
    metrics?: RuntimeMetricsTracker;
  }
): void {
  const adminGuard = [
    requireAuth(deps.auth),
    requireRole(['admin'], deps.risk),
    requireAdminStepUp(deps.secrets, deps.risk)
  ];

  app.post('/api/v1/admin/reconciliation/run', { preHandler: adminGuard }, async (request) => {
    const report = await deps.reconciliation.run(request.id);
    recordAuditLog(deps.db, {
      actorUserId: request.sessionCtx!.user.id,
      action: 'ADMIN_RECONCILIATION_RUN',
      resourceType: 'reconciliation_run',
      resourceId: report.runId,
      details: {
        totalChecked: report.totalChecked,
        unexplainedDivergences: report.unexplainedDivergences
      },
      correlationId: request.id
    });
    return { report };
  });

  app.get('/api/v1/admin/reconciliation/runs', { preHandler: adminGuard }, async () => {
    const runs = toPlainRows(
      deps.db.prepare(`SELECT * FROM reconciliation_runs ORDER BY started_at DESC LIMIT 50`).all()
    );
    return { runs };
  });

  app.get('/api/v1/admin/dlq', { preHandler: adminGuard }, async () => {
    return { items: deps.worker.listDlq() };
  });

  app.post('/api/v1/admin/dlq/:id/replay', { preHandler: adminGuard }, async (request) => {
    const { id } = request.params as { id: string };
    const replayed = deps.worker.replayDlqItem(id, request.sessionCtx!.user.id, request.id);
    await deps.worker.drain();
    return { replayed };
  });

  app.post('/api/v1/admin/secrets/rotate', { preHandler: adminGuard }, async (request, reply) => {
    const parsed = RotateSecretSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const summary = deps.secrets.rotateKey(
      parsed.data.scope,
      parsed.data.newKid,
      parsed.data.newSecret
    );
    recordAuditLog(deps.db, {
      actorUserId: request.sessionCtx!.user.id,
      action: 'ADMIN_SECRET_ROTATED',
      resourceType: 'secret_keys',
      resourceId: `${summary.scope}:${summary.kid}`,
      details: { scope: summary.scope, kid: summary.kid, fingerprintSha256: summary.fingerprintSha256 },
      correlationId: request.id
    });
    return { summary };
  });

  app.post('/api/v1/admin/backup', { preHandler: adminGuard }, async (request, reply) => {
    const parsed = BackupBodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const backupRoot = resolve('./backups');
    let dest: string;
    if (parsed.data.destPath !== undefined) {
      const rawName = parsed.data.destPath;
      if (!/^[a-zA-Z0-9._-]+\.sqlite$/.test(rawName) || rawName.includes('..')) {
        deps.risk.recordEvent({
          userId: request.sessionCtx!.user.id,
          sessionId: request.sessionCtx!.sessionId,
          ip: request.ip,
          ruleCode: 'API_EXPLOIT_ATTEMPT',
          explanation: 'Tentativa de path traversal ou nome de arquivo inválido em backup.',
          evidence: { requestedPath: rawName }
        });
        return reply.code(400).send({
          error: 'INVALID_BACKUP_PATH',
          message: 'Informe apenas o nome do arquivo .sqlite dentro do diretório backups/'
        });
      }
      dest = resolve(backupRoot, rawName);
      const rel = relative(backupRoot, dest);
      if (rel.startsWith('..') || isAbsolute(rel)) {
        return reply.code(400).send({ error: 'INVALID_BACKUP_PATH', message: 'Destino fora de backups/' });
      }
    } else {
      dest = resolve(backupRoot, `core-zero-${Date.now()}.sqlite`);
    }
    const created = await createSignedBackup({
      db: deps.db,
      destPath: dest,
      secrets: deps.secrets
    });
    recordAuditLog(deps.db, {
      actorUserId: request.sessionCtx!.user.id,
      action: 'ADMIN_BACKUP_CREATED',
      resourceType: 'backup',
      resourceId: created.manifest.sha256,
      details: { sizeBytes: created.manifest.sizeBytes, hmacKid: created.manifest.hmacKid },
      correlationId: request.id
    });
    return { backup: created };
  });

  app.get('/api/v1/admin/invariants', { preHandler: adminGuard }, async () => {
    return verifyLedgerInvariants(deps.db);
  });

  app.get('/api/v1/admin/runtime-status', { preHandler: adminGuard }, async () => {
    const readiness = deps.config
      ? await buildReadinessSnapshot({
          db: deps.db,
          config: deps.config,
          worker: deps.worker,
          financialCoreClient: deps.financialCoreClient ?? null
        })
      : { worker: deps.worker.getStatus() };
    return {
      readiness,
      metrics: deps.metrics?.getSnapshot() ?? null
    };
  });
}
