import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptField,
  encryptField,
  parseStorageKeyRing,
  purgeSqliteFreePages,
  rewrapEncryptedField,
} from "@/lib/security/field-crypto";

const KEY_V1 = crypto.randomBytes(32).toString("base64url");
const KEY_V2 = crypto.randomBytes(32).toString("base64url");
const ENV_V1: NodeJS.ProcessEnv = {
  ...process.env,
  IGC_STORAGE_ENCRYPTION_KEYS: `v1:${KEY_V1}`,
  IGC_STORAGE_ENCRYPTION_ACTIVE_KID: "v1",
};
const ENV_V1_V2: NodeJS.ProcessEnv = {
  ...process.env,
  IGC_STORAGE_ENCRYPTION_KEYS: `v1:${KEY_V1},v2:${KEY_V2}`,
  IGC_STORAGE_ENCRYPTION_ACTIVE_KID: "v2",
};
const ENV_V2_ONLY: NodeJS.ProcessEnv = {
  ...process.env,
  IGC_STORAGE_ENCRYPTION_KEYS: `v2:${KEY_V2}`,
  IGC_STORAGE_ENCRYPTION_ACTIVE_KID: "v2",
};

describe("Avaliação Criptografia AEAD em Repouso (node:sqlite descartável)", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  });

  function makeTmpDir(): string {
    const dir = fs.mkdtempSync(path.join("/tmp", "igc-aead-eval-"));
    dirs.push(dir);
    return dir;
  }

  it("valida os 11 cenários em SQLite WAL descartável (criação, migração, leitura, escrita, concorrência, WAL, backup, restore, rotação, erro de chave e crash WAL)", async () => {
    const dir = makeTmpDir();
    const dbPath = path.join(dir, "pam-eval.db");
    const secretA = "SEGREDO_PLAINTEXT_ALPHA_99887766";
    const secretB = "SEGREDO_PLAINTEXT_BETA_55443322";

    // 1) Criação com WAL + secure_delete
    const db = new DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA secure_delete = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE sensitive_vault (id TEXT PRIMARY KEY, secret_col TEXT NOT NULL);
      INSERT INTO sensitive_vault (id, secret_col) VALUES ('row_1', '${secretA}');
    `);
    expect(db.prepare("PRAGMA journal_mode").get()).toEqual({ journal_mode: "wal" });

    // 2) Migração plaintext -> AEAD + VACUUM + ausência de plaintext em .db e .db-wal
    const aad1 = "sensitive_vault:row_1:secret_col";
    const enc1 = encryptField(secretA, aad1, ENV_V1);
    db.prepare("UPDATE sensitive_vault SET secret_col = ? WHERE id = 'row_1'").run(enc1);
    purgeSqliteFreePages(db);

    const dbBytes = fs.readFileSync(dbPath);
    expect(dbBytes.includes(Buffer.from(secretA, "utf8"))).toBe(false);
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      expect(fs.readFileSync(walPath).includes(Buffer.from(secretA, "utf8"))).toBe(false);
    }

    // 3) Leitura AEAD + proteção AAD
    const stored1 = (db.prepare("SELECT secret_col FROM sensitive_vault WHERE id = 'row_1'").get() as { secret_col: string }).secret_col;
    expect(decryptField(stored1, aad1, ENV_V1)).toEqual({ plaintext: secretA, keyId: "v1" });
    expect(() => decryptField(stored1, "sensitive_vault:row_2:secret_col", ENV_V1)).toThrowError(
      expect.objectContaining({ code: "STORAGE_DECRYPT_FAILED" }),
    );

    // 4 & 5) Escrita concorrente e leitor+escritor sob WAL
    const writer2 = new DatabaseSync(dbPath);
    writer2.exec("PRAGMA busy_timeout = 5000;");
    const encB = encryptField(secretB, "sensitive_vault:row_2:secret_col", ENV_V1);
    writer2.prepare("INSERT INTO sensitive_vault (id, secret_col) VALUES ('row_2', ?)").run(encB);
    const reader = new DatabaseSync(dbPath);
    const countWhileWal = (reader.prepare("SELECT COUNT(*) AS c FROM sensitive_vault").get() as { c: number }).c;
    expect(countWhileWal).toBe(2);

    // 6) Comportamento WAL e checkpoint TRUNCATE
    const cp = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get() as { busy: number; log: number; checkpointed: number };
    expect(cp.busy).toBe(0);
    reader.close();
    writer2.close();

    // 7) Backup com VACUUM INTO e permissão 0600
    const backupPath = path.join(dir, "backup-aead.db");
    db.prepare("VACUUM INTO ?").run(backupPath);
    fs.chmodSync(backupPath, 0o600);
    expect(fs.statSync(backupPath).mode & 0o777).toBe(0o600);

    // 8) Restore e PRAGMA integrity_check
    const restoredPath = path.join(dir, "restored.db");
    fs.copyFileSync(backupPath, restoredPath);
    const restoredDb = new DatabaseSync(restoredPath);
    expect(restoredDb.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    const restoredRow1 = (restoredDb.prepare("SELECT secret_col FROM sensitive_vault WHERE id = 'row_1'").get() as { secret_col: string }).secret_col;
    expect(decryptField(restoredRow1, aad1, ENV_V1).plaintext).toBe(secretA);
    restoredDb.close();

    // 9) Rotação k1 -> k2
    const rows = db.prepare("SELECT id, secret_col FROM sensitive_vault").all() as { id: string; secret_col: string }[];
    for (const r of rows) {
      const rotated = rewrapEncryptedField(r.secret_col, `sensitive_vault:${r.id}:secret_col`, ENV_V1_V2);
      expect(rotated.startsWith("aeadv1:v2:")).toBe(true);
      db.prepare("UPDATE sensitive_vault SET secret_col = ? WHERE id = ?").run(rotated, r.id);
    }
    const row1V2 = (db.prepare("SELECT secret_col FROM sensitive_vault WHERE id = 'row_1'").get() as { secret_col: string }).secret_col;
    expect(decryptField(row1V2, aad1, ENV_V2_ONLY).plaintext).toBe(secretA);
    expect(() => decryptField(enc1, aad1, ENV_V2_ONLY)).toThrowError(
      expect.objectContaining({ code: "STORAGE_KEY_NOT_FOUND" }),
    );

    // 10) Falha fechada de chave ausente ou curta
    expect(() => parseStorageKeyRing({})).toThrowError(expect.objectContaining({ code: "STORAGE_KEY_MISSING" }));
    expect(() => parseStorageKeyRing({ IGC_STORAGE_ENCRYPTION_KEYS: "v1:curta" })).toThrowError(
      expect.objectContaining({ code: "STORAGE_KEY_INVALID" }),
    );
    expect(() => decryptField(row1V2, aad1, ENV_V1)).toThrowError(
      expect.objectContaining({ code: "STORAGE_KEY_NOT_FOUND" }),
    );

    // 11) Recuperação após WAL não checkpointado (simulação sem fechar escritor WAL antes de copiar WAL+DB)
    db.prepare("INSERT INTO sensitive_vault (id, secret_col) VALUES ('row_3', ?)").run(
      encryptField("CRASH_RECOVERY_VALUE", "sensitive_vault:row_3:secret_col", ENV_V2_ONLY),
    );
    const crashDir = path.join(dir, "crash-copy");
    fs.mkdirSync(crashDir);
    fs.copyFileSync(dbPath, path.join(crashDir, "pam-eval.db"));
    if (fs.existsSync(walPath)) fs.copyFileSync(walPath, path.join(crashDir, "pam-eval.db-wal"));
    if (fs.existsSync(`${dbPath}-shm`)) fs.copyFileSync(`${dbPath}-shm`, path.join(crashDir, "pam-eval.db-shm"));
    db.close();

    const recovered = new DatabaseSync(path.join(crashDir, "pam-eval.db"));
    expect(recovered.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    const row3 = recovered.prepare("SELECT secret_col FROM sensitive_vault WHERE id = 'row_3'").get() as { secret_col: string } | undefined;
    expect(row3).toBeTruthy();
    expect(decryptField(row3!.secret_col, "sensitive_vault:row_3:secret_col", ENV_V2_ONLY).plaintext).toBe("CRASH_RECOVERY_VALUE");
    recovered.close();
  });
});
