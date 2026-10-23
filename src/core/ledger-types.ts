import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, toPlainRows } from '../db/client.js';

export type LedgerTxType =
  | 'CREDIT_GRANT'
  | 'CREDIT_REVERSAL'
  | 'ROUND_RESERVE'
  | 'ROUND_SETTLE'
  | 'ROUND_RELEASE';

export interface LedgerEntrySpec {
  accountId: string;
  signedDeltaMinor: number;
}

export interface LedgerTransactionResult {
  txId: string;
  idempotencyKey: string;
  txType: LedgerTxType;
  duplicated: boolean;
}

export interface UserBalanceSnapshot {
  userId: string;
  currency: 'FCT';
  availableMinor: number;
  reservedMinor: number;
  totalMinor: number;
}

export interface LedgerHistoryItem {
  txId: string;
  idempotencyKey: string;
  txType: LedgerTxType;
  referenceId: string;
  accountCode: string;
  accountType: string;
  signedDeltaMinor: number;
  createdAt: string;
}

export interface LedgerInvariantCheck {
  ok: boolean;
  violations: string[];
  globalEntriesSum: number;
  accountsChecked: number;
  transactionsChecked: number;
}

export class InsufficientCreditsError extends Error {
  readonly code = 'INSUFFICIENT_CREDITS';
  constructor(message = 'Saldo insuficiente de créditos fictícios') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

export class IdempotencyConflictError extends Error {
  readonly statusCode = 409;
  readonly code = 'IDEMPOTENCY_CONFLICT';
  constructor(message = 'Chave de idempotência reutilizada com parâmetros incompatíveis') {
    super(message);
    this.name = 'IdempotencyConflictError';
  }
}

export const SYSTEM_TREASURY_CODE = 'SYS:TREASURY:FCT';
export const SYSTEM_HOUSE_POOL_CODE = 'SYS:HOUSE_POOL:FCT';

export function ensureSystemAccounts(db: SqliteDatabase): {
  treasuryId: string;
  housePoolId: string;
} {
  const now = new Date().toISOString();
  const upsert = db.prepare(
    `INSERT INTO ledger_accounts (id, code, owner_user_id, account_type, currency, balance_minor, created_at)
     VALUES (?, ?, NULL, ?, 'FCT', 0, ?)
     ON CONFLICT(code) DO NOTHING`
  );
  upsert.run(`acc_sys_treasury`, SYSTEM_TREASURY_CODE, 'SYSTEM_TREASURY', now);
  upsert.run(`acc_sys_house_pool`, SYSTEM_HOUSE_POOL_CODE, 'SYSTEM_HOUSE_POOL', now);

  const treasury = toPlainRow<{ id: string }>(
    db.prepare(`SELECT id FROM ledger_accounts WHERE code = ?`).get(SYSTEM_TREASURY_CODE)
  );
  const housePool = toPlainRow<{ id: string }>(
    db.prepare(`SELECT id FROM ledger_accounts WHERE code = ?`).get(SYSTEM_HOUSE_POOL_CODE)
  );
  if (!treasury || !housePool) {
    throw new Error('Falha ao inicializar contas contábeis do sistema');
  }
  return { treasuryId: treasury.id, housePoolId: housePool.id };
}

export function ensureUserAccounts(
  db: SqliteDatabase,
  userId: string
): { availableId: string; reservedId: string } {
  const now = new Date().toISOString();
  const availableCode = `USR:${userId}:AVAILABLE:FCT`;
  const reservedCode = `USR:${userId}:RESERVED:FCT`;

  const insert = db.prepare(
    `INSERT INTO ledger_accounts (id, code, owner_user_id, account_type, currency, balance_minor, created_at)
     VALUES (?, ?, ?, ?, 'FCT', 0, ?)
     ON CONFLICT(code) DO NOTHING`
  );
  insert.run(`acc_avail_${userId}`, availableCode, userId, 'USER_AVAILABLE', now);
  insert.run(`acc_res_${userId}`, reservedCode, userId, 'USER_RESERVED', now);

  const avail = toPlainRow<{ id: string }>(
    db.prepare(`SELECT id FROM ledger_accounts WHERE code = ?`).get(availableCode)
  );
  const res = toPlainRow<{ id: string }>(
    db.prepare(`SELECT id FROM ledger_accounts WHERE code = ?`).get(reservedCode)
  );
  if (!avail || !res) {
    throw new Error(`Falha ao garantir contas de ledger para usuário '${userId}'`);
  }
  return { availableId: avail.id, reservedId: res.id };
}

export function verifyLedgerInvariants(db: SqliteDatabase): LedgerInvariantCheck {
  const violations: string[] = [];

  const unbalancedTx = toPlainRows<{ id: string; net_sum: number }>(
    db
      .prepare(
        `SELECT t.id, COALESCE(SUM(e.signed_delta_minor), 0) AS net_sum
         FROM ledger_transactions t
         LEFT JOIN ledger_entries e ON e.tx_id = t.id
         GROUP BY t.id
         HAVING net_sum != 0 OR COUNT(e.id) < 2`
      )
      .all()
  );
  for (const tx of unbalancedTx) {
    violations.push(`Transação '${tx.id}' desbalanceada (net_sum=${tx.net_sum})`);
  }

  const globalRow = toPlainRow<{ total: number | null }>(
    db.prepare(`SELECT COALESCE(SUM(signed_delta_minor), 0) AS total FROM ledger_entries`).get()
  );
  const globalEntriesSum = Number(globalRow?.total ?? 0);
  if (globalEntriesSum !== 0) {
    violations.push(`Soma global de partidas dobradas != 0 (${globalEntriesSum})`);
  }

  const negativeUserAccs = toPlainRows<{ id: string; code: string; balance_minor: number }>(
    db
      .prepare(
        `SELECT id, code, balance_minor
         FROM ledger_accounts
         WHERE account_type NOT LIKE 'SYSTEM_%' AND balance_minor < 0`
      )
      .all()
  );
  for (const acc of negativeUserAccs) {
    violations.push(`Conta de usuário negativa '${acc.code}': ${acc.balance_minor}`);
  }

  const mismatchAccs = toPlainRows<{
    id: string;
    code: string;
    balance_minor: number;
    entries_sum: number;
  }>(
    db
      .prepare(
        `SELECT a.id, a.code, a.balance_minor, COALESCE(SUM(e.signed_delta_minor), 0) AS entries_sum
         FROM ledger_accounts a
         LEFT JOIN ledger_entries e ON e.account_id = a.id
         GROUP BY a.id
         HAVING a.balance_minor != entries_sum`
      )
      .all()
  );
  for (const acc of mismatchAccs) {
    violations.push(
      `Cache de saldo divergente em '${acc.code}': balance_minor=${acc.balance_minor}, entries_sum=${acc.entries_sum}`
    );
  }

  const triggers = toPlainRows<{ name: string }>(
    db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'trigger' AND name IN (
           'trg_ledger_tx_no_update',
           'trg_ledger_tx_no_delete',
           'trg_ledger_entries_no_update',
           'trg_ledger_entries_no_delete'
         )`
      )
      .all()
  );
  if (triggers.length < 4) {
    violations.push(`Triggers append-only ausentes (${triggers.length}/4 encontrados)`);
  }

  const accCount = toPlainRow<{ c: number }>(
    db.prepare(`SELECT COUNT(*) AS c FROM ledger_accounts`).get()
  )?.c;
  const txCount = toPlainRow<{ c: number }>(
    db.prepare(`SELECT COUNT(*) AS c FROM ledger_transactions`).get()
  )?.c;

  return {
    ok: violations.length === 0,
    violations,
    globalEntriesSum,
    accountsChecked: Number(accCount ?? 0),
    transactionsChecked: Number(txCount ?? 0)
  };
}
