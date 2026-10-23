import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows, withTransaction } from '../db/client.js';
import {
  ensureSystemAccounts,
  ensureUserAccounts,
  IdempotencyConflictError,
  InsufficientCreditsError,
  type LedgerEntrySpec,
  type LedgerHistoryItem,
  type LedgerInvariantCheck,
  type LedgerTransactionResult,
  type LedgerTxType,
  type UserBalanceSnapshot
} from './ledger-types.js';

export {
  ensureSystemAccounts,
  ensureUserAccounts,
  IdempotencyConflictError,
  InsufficientCreditsError,
  SYSTEM_HOUSE_POOL_CODE,
  SYSTEM_TREASURY_CODE,
  verifyLedgerInvariants,
  type LedgerEntrySpec,
  type LedgerHistoryItem,
  type LedgerInvariantCheck,
  type LedgerTransactionResult,
  type LedgerTxType,
  type UserBalanceSnapshot
} from './ledger-types.js';

export class LedgerService {
  constructor(private readonly db: SqliteDatabase) {
    ensureSystemAccounts(this.db);
  }

  postTransaction(params: {
    idempotencyKey: string;
    txType: LedgerTxType;
    referenceId: string;
    metadata?: Record<string, unknown>;
    entries: LedgerEntrySpec[];
  }): LedgerTransactionResult {
    if (params.entries.length < 2) {
      throw new Error('Transação double-entry exige no mínimo 2 lançamentos');
    }
    const netSum = params.entries.reduce((acc, e) => acc + e.signedDeltaMinor, 0);
    if (netSum !== 0) {
      throw new Error(`Transação double-entry desbalanceada: soma=${netSum}`);
    }
    for (const entry of params.entries) {
      if (!Number.isSafeInteger(entry.signedDeltaMinor) || entry.signedDeltaMinor === 0) {
        throw new Error('signedDeltaMinor deve ser inteiro diferente de zero');
      }
    }

    return withTransaction(this.db, () => {
      const existing = toPlainRow<{ id: string; tx_type: LedgerTxType; reference_id: string }>(
        this.db
          .prepare(`SELECT id, tx_type, reference_id FROM ledger_transactions WHERE idempotency_key = ?`)
          .get(params.idempotencyKey)
      );
      if (existing) {
        if (existing.tx_type !== params.txType) {
          throw new IdempotencyConflictError(
            `Conflito de idempotência em '${params.idempotencyKey}': tx_type divergente.`
          );
        }
        const existingEntries = toPlainRows<{ account_id: string; signed_delta_minor: number }>(
          this.db
            .prepare(
              `SELECT account_id, signed_delta_minor FROM ledger_entries WHERE tx_id = ? ORDER BY rowid ASC`
            )
            .all(existing.id)
        );
        const sameEntries =
          existingEntries.length === params.entries.length &&
          existingEntries.every((e, idx) => {
            const target = params.entries[idx];
            return (
              target !== undefined &&
              e.account_id === target.accountId &&
              e.signed_delta_minor === target.signedDeltaMinor
            );
          });
        if (!sameEntries) {
          throw new IdempotencyConflictError(
            `Conflito de idempotência em '${params.idempotencyKey}': lançamentos divergem.`
          );
        }
        return {
          txId: existing.id,
          idempotencyKey: params.idempotencyKey,
          txType: existing.tx_type,
          duplicated: true
        };
      }

      const now = new Date().toISOString();
      const txId = `ltx_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO ledger_transactions (id, idempotency_key, tx_type, reference_id, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          txId,
          params.idempotencyKey,
          params.txType,
          params.referenceId,
          JSON.stringify(params.metadata ?? {}),
          now
        );

      const insertEntry = this.db.prepare(
        `INSERT INTO ledger_entries (id, tx_id, account_id, signed_delta_minor, created_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      const getAccount = this.db.prepare(
        `SELECT id, account_type, balance_minor FROM ledger_accounts WHERE id = ?`
      );
      const updateBalance = this.db.prepare(
        `UPDATE ledger_accounts SET balance_minor = balance_minor + ? WHERE id = ?`
      );

      for (const entry of params.entries) {
        const account = toPlainRow<{ id: string; account_type: string; balance_minor: number }>(
          getAccount.get(entry.accountId)
        );
        if (!account) {
          throw new Error(`Conta contábil inexistente: '${entry.accountId}'`);
        }
        const projected = account.balance_minor + entry.signedDeltaMinor;
        if (!account.account_type.startsWith('SYSTEM_') && projected < 0) {
          throw new InsufficientCreditsError(
            `Saldo insuficiente na conta '${account.id}' (atual=${account.balance_minor}, delta=${entry.signedDeltaMinor})`
          );
        }

        insertEntry.run(`len_${randomUUID()}`, txId, entry.accountId, entry.signedDeltaMinor, now);
        updateBalance.run(entry.signedDeltaMinor, entry.accountId);
      }

      return {
        txId,
        idempotencyKey: params.idempotencyKey,
        txType: params.txType,
        duplicated: false
      };
    });
  }

  grantFictionalCredits(params: {
    userId: string;
    amountMinor: number;
    idempotencyKey: string;
    referenceId: string;
    metadata?: Record<string, unknown>;
  }): LedgerTransactionResult {
    if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error('amountMinor deve ser inteiro positivo');
    }
    const { treasuryId } = ensureSystemAccounts(this.db);
    const { availableId } = ensureUserAccounts(this.db, params.userId);
    return this.postTransaction({
      idempotencyKey: params.idempotencyKey,
      txType: 'CREDIT_GRANT',
      referenceId: params.referenceId,
      metadata: { ...params.metadata, currency: 'FCT', simulated: true },
      entries: [
        { accountId: treasuryId, signedDeltaMinor: -params.amountMinor },
        { accountId: availableId, signedDeltaMinor: params.amountMinor }
      ]
    });
  }

  reverseFictionalCredits(params: {
    userId: string;
    amountMinor: number;
    idempotencyKey: string;
    referenceId: string;
    metadata?: Record<string, unknown>;
  }): LedgerTransactionResult {
    if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error('amountMinor deve ser inteiro positivo');
    }
    const { treasuryId } = ensureSystemAccounts(this.db);
    const { availableId } = ensureUserAccounts(this.db, params.userId);
    return this.postTransaction({
      idempotencyKey: params.idempotencyKey,
      txType: 'CREDIT_REVERSAL',
      referenceId: params.referenceId,
      metadata: { ...params.metadata, currency: 'FCT', simulated: true },
      entries: [
        { accountId: availableId, signedDeltaMinor: -params.amountMinor },
        { accountId: treasuryId, signedDeltaMinor: params.amountMinor }
      ]
    });
  }

  reserveCredits(params: {
    userId: string;
    amountMinor: number;
    idempotencyKey: string;
    referenceId: string;
  }): LedgerTransactionResult {
    if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
      throw new Error('amountMinor deve ser inteiro positivo');
    }
    const { availableId, reservedId } = ensureUserAccounts(this.db, params.userId);
    return this.postTransaction({
      idempotencyKey: params.idempotencyKey,
      txType: 'ROUND_RESERVE',
      referenceId: params.referenceId,
      entries: [
        { accountId: availableId, signedDeltaMinor: -params.amountMinor },
        { accountId: reservedId, signedDeltaMinor: params.amountMinor }
      ]
    });
  }

  settleRound(params: {
    userId: string;
    stakeMinor: number;
    payoutMinor: number;
    idempotencyKey: string;
    referenceId: string;
  }): LedgerTransactionResult {
    const { housePoolId } = ensureSystemAccounts(this.db);
    const { availableId, reservedId } = ensureUserAccounts(this.db, params.userId);
    const entries: LedgerEntrySpec[] = [
      { accountId: reservedId, signedDeltaMinor: -params.stakeMinor },
      { accountId: housePoolId, signedDeltaMinor: params.stakeMinor }
    ];
    if (params.payoutMinor > 0) {
      entries.push(
        { accountId: housePoolId, signedDeltaMinor: -params.payoutMinor },
        { accountId: availableId, signedDeltaMinor: params.payoutMinor }
      );
    }
    return this.postTransaction({
      idempotencyKey: params.idempotencyKey,
      txType: 'ROUND_SETTLE',
      referenceId: params.referenceId,
      entries
    });
  }

  releaseReservation(params: {
    userId: string;
    amountMinor: number;
    idempotencyKey: string;
    referenceId: string;
  }): LedgerTransactionResult {
    const { availableId, reservedId } = ensureUserAccounts(this.db, params.userId);
    return this.postTransaction({
      idempotencyKey: params.idempotencyKey,
      txType: 'ROUND_RELEASE',
      referenceId: params.referenceId,
      entries: [
        { accountId: reservedId, signedDeltaMinor: -params.amountMinor },
        { accountId: availableId, signedDeltaMinor: params.amountMinor }
      ]
    });
  }

  getUserBalance(userId: string): UserBalanceSnapshot {
    const { availableId, reservedId } = ensureUserAccounts(this.db, userId);
    const availRow = toPlainRow<{ balance_minor: number }>(
      this.db.prepare(`SELECT balance_minor FROM ledger_accounts WHERE id = ?`).get(availableId)
    );
    const resRow = toPlainRow<{ balance_minor: number }>(
      this.db.prepare(`SELECT balance_minor FROM ledger_accounts WHERE id = ?`).get(reservedId)
    );
    const availableMinor = Number(availRow?.balance_minor ?? 0);
    const reservedMinor = Number(resRow?.balance_minor ?? 0);
    return {
      userId,
      currency: 'FCT',
      availableMinor,
      reservedMinor,
      totalMinor: availableMinor + reservedMinor
    };
  }

  getUserHistory(userId: string, limit = 50): LedgerHistoryItem[] {
    const rows = toPlainRows<{
      tx_id: string;
      idempotency_key: string;
      tx_type: LedgerTxType;
      reference_id: string;
      account_code: string;
      account_type: string;
      signed_delta_minor: number;
      created_at: string;
    }>(
      this.db
        .prepare(
          `SELECT
             t.id AS tx_id,
             t.idempotency_key,
             t.tx_type,
             t.reference_id,
             a.code AS account_code,
             a.account_type,
             e.signed_delta_minor,
             t.created_at
           FROM ledger_entries e
           JOIN ledger_transactions t ON t.id = e.tx_id
           JOIN ledger_accounts a ON a.id = e.account_id
           WHERE a.owner_user_id = ?
           ORDER BY t.created_at DESC, e.rowid DESC
           LIMIT ?`
        )
        .all(userId, limit)
    );

    return rows.map((r) => ({
      txId: r.tx_id,
      idempotencyKey: r.idempotency_key,
      txType: r.tx_type,
      referenceId: r.reference_id,
      accountCode: r.account_code,
      accountType: r.account_type,
      signedDeltaMinor: r.signed_delta_minor,
      createdAt: r.created_at
    }));
  }
}
