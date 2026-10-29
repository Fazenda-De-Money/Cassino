import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, withTransaction } from '../db/client.js';
import { verifyLedgerInvariants } from '../core/ledger.js';
import type { RiskEngine } from '../risk/engine.js';
import type { LedgerMode } from '../security/config.js';
import type { PaymentProviderName, ProviderOperationRecord } from './provider.js';
import {
  createReconciliationRunCache,
  reconcileOperationWithFinancialCore,
  type CrossFindingType
} from './reconciliation-cross.js';
import type { PaymentOperationRecord, PaymentService } from './service.js';

export type FindingType = CrossFindingType;

export interface ReconciliationFinding {
  id: string;
  operationId: string | null;
  provider: string | null;
  findingType: FindingType;
  severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  resolved: boolean;
  details: Record<string, unknown>;
}

export interface ReconciliationReport {
  runId: string;
  startedAt: string;
  completedAt: string;
  totalChecked: number;
  autoReconciled: number;
  findingsCount: number;
  unexplainedDivergences: number;
  ledgerInvariantsOk: boolean;
  ledgerMode: LedgerMode;
  financialCoreChecked: number;
  findings: ReconciliationFinding[];
}

export class ReconciliationService {
  constructor(
    private readonly db: SqliteDatabase,
    private readonly payments: PaymentService,
    private readonly risk: RiskEngine
  ) {}

  async run(correlationId = `rec_${randomUUID()}`): Promise<ReconciliationReport> {
    const runId = `rec_${randomUUID()}`;
    const startedAt = new Date().toISOString();

    const localOps = this.payments.listOperations();
    const providerOpsMap = new Map<string, ProviderOperationRecord>();

    for (const provider of this.payments.listRegisteredProviders()) {
      const items = await provider.listOperations();
      for (const item of items) {
        providerOpsMap.set(`${provider.name}:${item.providerTxId}`, item);
      }
    }

    const findings: ReconciliationFinding[] = [];
    let autoReconciled = 0;
    let financialCoreChecked = 0;
    const runCache = createReconciliationRunCache();

    const addFinding = (f: Omit<ReconciliationFinding, 'id'>) => {
      findings.push({ id: `rcf_${randomUUID()}`, ...f });
    };

    const seenProviderKeys = new Set<string>();

    for (const local of localOps) {
      const key = `${local.provider}:${local.providerTxId}`;
      const remote = providerOpsMap.get(key);
      if (remote) {
        seenProviderKeys.add(key);
      }

      if (remote && remote.amountMinor !== local.expectedAmountMinor) {
        if (local.state !== 'RECONCILIATION_REQUIRED' && local.state !== 'FAILED' && local.state !== 'CANCELLED' && local.state !== 'REVERSED') {
          this.payments.transitionState({
            operationId: local.id,
            toState: 'RECONCILIATION_REQUIRED',
            reason: `Reconciliação detectou divergência de valor: local=${local.expectedAmountMinor}, provedor=${remote.amountMinor}`,
            actor: 'reconciliation_engine',
            correlationId
          });
        }
        this.risk.recordEvent({
          userId: local.userId,
          ruleCode: 'RECORD_INCONSISTENCY',
          explanation: 'Divergência de valor encontrada durante reconciliação three-way.',
          evidence: {
            operationId: local.id,
            expectedAmountMinor: local.expectedAmountMinor,
            providerAmountMinor: remote.amountMinor
          }
        });
        addFinding({
          operationId: local.id,
          provider: local.provider,
          findingType: 'AMOUNT_MISMATCH',
          severity: 'HIGH',
          resolved: false,
          details: { expected: local.expectedAmountMinor, provider: remote.amountMinor }
        });
        continue;
      }

      // Caso clássico: webhook perdido — provedor confirmou e valor bate, mas local ainda está pendente
      if (
        remote &&
        remote.state === 'CONFIRMED' &&
        (local.state === 'CREATED' || local.state === 'PENDING' || local.state === 'PROCESSING')
      ) {
        await this.payments.confirmAndCredit({
          operationId: local.id,
          reason: 'reconciliation_missed_webhook_recovery',
          actor: 'reconciliation_engine',
          correlationId
        });
        autoReconciled++;
        addFinding({
          operationId: local.id,
          provider: local.provider,
          findingType: 'MISSED_WEBHOOK_AUTO_RECONCILED',
          severity: 'INFO',
          resolved: true,
          details: { previousState: local.state, newState: 'CONFIRMED', amountMinor: local.expectedAmountMinor }
        });
        continue;
      }

      // Verificar se operação CONFIRMED ou REVERSED possui lançamento contábil correspondente
      const currentOp: PaymentOperationRecord = this.payments.getOperation(local.id);
      if (this.payments.ledgerMode === 'financial_core' && this.payments.financialCoreClient) {
        const res = await reconcileOperationWithFinancialCore({
          db: this.db,
          payments: this.payments,
          risk: this.risk,
          client: this.payments.financialCoreClient,
          op: currentOp,
          correlationId,
          runCache,
          addFinding
        });
        if (res.checked) financialCoreChecked++;
      } else if (currentOp.state === 'CONFIRMED' || currentOp.state === 'REVERSED') {
        const confirmTx = toPlainRow<{ id: string }>(
          this.db
            .prepare(`SELECT id FROM ledger_transactions WHERE idempotency_key = ?`)
            .get(`payment:confirm:${currentOp.id}`)
        );
        if (!confirmTx) {
          addFinding({
            operationId: currentOp.id,
            provider: currentOp.provider,
            findingType: 'MISSING_LEDGER_ENTRY',
            severity: 'CRITICAL',
            resolved: false,
            details: { state: currentOp.state, missing: 'CREDIT_GRANT' }
          });
        }
        if (currentOp.state === 'REVERSED') {
          const reverseTx = toPlainRow<{ id: string }>(
            this.db
              .prepare(`SELECT id FROM ledger_transactions WHERE idempotency_key = ?`)
              .get(`payment:reverse:${currentOp.id}`)
          );
          if (!reverseTx) {
            addFinding({
              operationId: currentOp.id,
              provider: currentOp.provider,
              findingType: 'MISSING_LEDGER_ENTRY',
              severity: 'CRITICAL',
              resolved: false,
              details: { state: currentOp.state, missing: 'CREDIT_REVERSAL' }
            });
          }
        }
      }

      const latestOp = this.payments.getOperation(local.id);
      if (
        remote &&
        remote.state !== latestOp.state &&
        latestOp.state !== 'RECONCILIATION_REQUIRED' &&
        !(remote.state === 'PENDING' && latestOp.state === 'FAILED')
      ) {
        if (latestOp.state === 'CONFIRMED' && remote.state === 'REVERSED') {
          await this.payments.reverseAndDebit({
            operationId: latestOp.id,
            reason: 'reconciliation_missed_reversal',
            actor: 'reconciliation_engine',
            correlationId
          });
          autoReconciled++;
          addFinding({
            operationId: latestOp.id,
            provider: latestOp.provider,
            findingType: 'MISSED_WEBHOOK_AUTO_RECONCILED',
            severity: 'INFO',
            resolved: true,
            details: { previousState: 'CONFIRMED', newState: 'REVERSED' }
          });
        } else {
          addFinding({
            operationId: latestOp.id,
            provider: latestOp.provider,
            findingType: 'STATE_DIVERGENCE',
            severity: 'HIGH',
            resolved: false,
            details: { localState: latestOp.state, providerState: remote.state }
          });
        }
      }
    }

    for (const [key, remote] of providerOpsMap.entries()) {
      if (!seenProviderKeys.has(key)) {
        addFinding({
          operationId: remote.operationId,
          provider: remote.provider as PaymentProviderName,
          findingType: 'ORPHAN_PROVIDER_OPERATION',
          severity: 'HIGH',
          resolved: false,
          details: { providerTxId: remote.providerTxId, state: remote.state }
        });
      }
    }

    const inv = verifyLedgerInvariants(this.db);
    if (!inv.ok) {
      for (const violation of inv.violations) {
        addFinding({
          operationId: null,
          provider: null,
          findingType: 'LEDGER_INVARIANT_VIOLATION',
          severity: 'CRITICAL',
          resolved: false,
          details: { violation }
        });
      }
    }

    const unexplainedDivergences = findings.filter((f) => !f.resolved).length;
    const completedAt = new Date().toISOString();

    withTransaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO reconciliation_runs (
             id, started_at, completed_at, total_checked, auto_reconciled,
             findings_count, unexplained_divergences, ledger_invariants_ok,
             ledger_mode, financial_core_checked
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          runId,
          startedAt,
          completedAt,
          localOps.length,
          autoReconciled,
          findings.length,
          unexplainedDivergences,
          inv.ok ? 1 : 0,
          this.payments.ledgerMode,
          financialCoreChecked
        );

      const insertFinding = this.db.prepare(
        `INSERT INTO reconciliation_findings (
           id, run_id, operation_id, provider, finding_type, severity, resolved, details_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const f of findings) {
        insertFinding.run(
          f.id,
          runId,
          f.operationId,
          f.provider,
          f.findingType,
          f.severity,
          f.resolved ? 1 : 0,
          JSON.stringify(f.details),
          completedAt
        );
      }
    });

    return {
      runId,
      startedAt,
      completedAt,
      totalChecked: localOps.length,
      autoReconciled,
      findingsCount: findings.length,
      unexplainedDivergences,
      ledgerInvariantsOk: inv.ok,
      ledgerMode: this.payments.ledgerMode,
      financialCoreChecked,
      findings
    };
  }
}
