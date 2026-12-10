import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { bootstrapSecurityBaseline, SecurityBaselineError, validateSecurityBaseline } from "./bootstrap";
import { SCHEMA_SQL } from "./schema";

type SqliteModule = typeof import("node:sqlite");

function getDatabaseSync(): SqliteModule["DatabaseSync"] {
  const mod = process.getBuiltinModule("node:sqlite") as SqliteModule | undefined;
  if (!mod?.DatabaseSync) {
    throw new Error("Builtin module node:sqlite is unavailable in this runtime");
  }
  return mod.DatabaseSync;
}

let cachedDb: DatabaseSync | null = null;
let cachedPath: string | null = null;
let seedFn: ((db: DatabaseSync) => void) | null = null;

export function registerSeedHandler(fn: (db: DatabaseSync) => void): void {
  seedFn = fn;
}

export function resolveDbPath(): string {
  const raw = process.env.IGC_DB_PATH || path.join(process.cwd(), "data", "igaming-core-pam.db");
  if (raw === ":memory:") return raw;
  const dir = path.dirname(raw);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    // ignore chmod restrictions on virtual filesystems
  }
  return raw;
}

function tightenSqlitePermissions(targetPath: string): void {
  if (targetPath === ":memory:") return;
  for (const candidate of [targetPath, `${targetPath}-wal`, `${targetPath}-shm`]) {
    if (fs.existsSync(candidate)) {
      try {
        fs.chmodSync(candidate, 0o600);
      } catch {
        // ignore chmod errors on read-only mounts
      }
    }
  }
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (cachedDb && cachedPath === targetPath) {
    return cachedDb;
  }
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore close errors during switch
    }
    cachedDb = null;
  }

  const DatabaseSyncCtor = getDatabaseSync();
  const db = new DatabaseSyncCtor(targetPath);
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA cache_size = -4096;");
  db.exec(SCHEMA_SQL);
  const sessionCols = db.prepare("PRAGMA table_info(sessions)").all() as Array<{ name: string }>;
  if (!sessionCols.some((c) => c.name === "session_scope")) {
    db.exec("ALTER TABLE sessions ADD COLUMN session_scope TEXT NOT NULL DEFAULT 'ADMIN';");
  }

  tightenSqlitePermissions(targetPath);

  try {
    // 1) bootstrap estrutural obrigatório (independe do seed); 2) seed sintético só quando permitido;
    // 3) validação: estrutura incompleta ou inconsistente falha fechado e o banco não fica em cache.
    bootstrapSecurityBaseline(db);
    if (seedFn && syntheticSeedAllowed()) {
      const countRow = db.prepare("SELECT COUNT(*) as total FROM users").get() as { total: number } | undefined;
      if (!countRow || countRow.total === 0) {
        seedFn(db);
      }
    }
    const problems = validateSecurityBaseline(db);
    if (problems.length > 0) throw new SecurityBaselineError(problems);
  } catch (err) {
    try {
      db.close();
    } catch {
      // ignore close errors on failed bootstrap
    }
    throw err;
  }
  tightenSqlitePermissions(targetPath);

  cachedDb = db;
  cachedPath = targetPath;
  return db;
}

export function syntheticSeedAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" || env.IGC_ALLOW_SYNTHETIC_SEED === "true";
}

export function resetDbForTests(newPath?: string): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore
    }
  }
  cachedDb = null;
  cachedPath = null;
  if (newPath) {
    process.env.IGC_DB_PATH = newPath;
  }
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn();
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}
