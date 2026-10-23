import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const SCHEMA_PATH = existsSync(resolve(__dirname, 'schema.sql'))
  ? resolve(__dirname, 'schema.sql')
  : resolve(__dirname, '../../src/db/schema.sql');

export type SqliteDatabase = DatabaseSync;

export function toPlainRow<T extends object>(row: unknown): T | undefined {
  if (!row || typeof row !== 'object') {
    return undefined;
  }
  return { ...(row as Record<string, unknown>) } as T;
}

export function toPlainRows<T extends object>(rows: unknown[]): T[] {
  return rows.map((r) => ({ ...(r as Record<string, unknown>) }) as T);
}

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  return db;
}

const SAVEPOINT_COMMANDS: readonly { save: string; release: string; rollback: string }[] = [
  { save: 'SAVEPOINT sp_1', release: 'RELEASE SAVEPOINT sp_1', rollback: 'ROLLBACK TO SAVEPOINT sp_1' },
  { save: 'SAVEPOINT sp_2', release: 'RELEASE SAVEPOINT sp_2', rollback: 'ROLLBACK TO SAVEPOINT sp_2' },
  { save: 'SAVEPOINT sp_3', release: 'RELEASE SAVEPOINT sp_3', rollback: 'ROLLBACK TO SAVEPOINT sp_3' },
  { save: 'SAVEPOINT sp_4', release: 'RELEASE SAVEPOINT sp_4', rollback: 'ROLLBACK TO SAVEPOINT sp_4' }
];

const transactionDepth = new WeakMap<DatabaseSync, number>();

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = transactionDepth.get(db) ?? 0;
  if (depth > 0) {
    const cmds = SAVEPOINT_COMMANDS[depth - 1];
    if (!cmds) {
      throw new Error('Profundidade máxima de savepoints aninhados excedida');
    }
    transactionDepth.set(db, depth + 1);
    db.exec(cmds.save);
    try {
      const result = fn();
      db.exec(cmds.release);
      return result;
    } catch (error) {
      db.exec(cmds.rollback);
      db.exec(cmds.release);
      throw error;
    } finally {
      transactionDepth.set(db, depth);
    }
  }

  transactionDepth.set(db, 1);
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignora erro secundário se a conexão já reverteu
    }
    throw error;
  } finally {
    transactionDepth.set(db, 0);
  }
}
