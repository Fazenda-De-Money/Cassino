import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db/connection";
import { hashPassword } from "@/lib/security/argon2";
import { logAuditEvent, verifyAuditChain } from "@/lib/security/audit";
import { requestPasswordReset } from "@/lib/services/auth/password-reset-service";

describe("Privacidade e permissões do armazenamento SQLite PAM (AUDIT-A-MED-006)", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    resetDbForTests();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("cria diretório 0700, arquivo SQLite 0600 e redige tokens/campos sensíveis no outbox e audit log", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cz-pam-priv-"));
    tempDirs.push(tmpDir);
    const dbDir = path.join(tmpDir, "secure-db");
    const dbPath = path.join(dbDir, "pam.sqlite");

    resetDbForTests(dbPath);
    const db = getDb();

    expect(fs.statSync(dbDir).mode & 0o777).toBe(0o700);
    expect(fs.statSync(dbPath).mode & 0o777).toBe(0o600);

    const now = new Date().toISOString();
    const userId = "usr_priv_synth_1";
    db.prepare(
      `INSERT INTO users (
        id, email, synthetic_handle, display_name, password_hash, role, status,
        declared_birth_year, region_code, locale, timezone, mfa_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'PLAYER', 'ACTIVE', 1995, 'BR-LAB', 'pt-BR', 'America/Sao_Paulo', 0, ?, ?)`,
    ).run(userId, "priv.synth@lab.igaming.test", "priv_synth", "Priv Synth", hashPassword("frase segura para teste"), now, now);

    requestPasswordReset("priv.synth@lab.igaming.test", "ip-hash-1", "PLAYER");
    const outboxRow = db.prepare("SELECT token_preview_ref FROM simulated_email_outbox WHERE user_id = ?").get(userId) as {
      token_preview_ref: string;
    };
    expect(outboxRow.token_preview_ref.startsWith("redacted:")).toBe(true);
    expect(outboxRow.token_preview_ref.length).toBeLessThan(32);

    logAuditEvent(db, {
      actorId: userId,
      actorRole: "PLAYER",
      action: "PRIVACY_CHECK",
      resourceType: "user",
      resourceId: userId,
      outcome: "SUCCESS",
      before: { password: "frase-em-claro-secreta", token: "tok-123" },
      after: { mfa_secret_enc: "enc-xyz" },
    });
    const auditRow = db
      .prepare("SELECT before_json, after_json FROM audit_logs WHERE actor_id = ? AND action = 'PRIVACY_CHECK'")
      .get(userId) as {
      before_json: string;
      after_json: string;
    };
    expect(auditRow.before_json).not.toContain("frase-em-claro-secreta");
    expect(auditRow.before_json).not.toContain("tok-123");
    expect(auditRow.after_json).not.toContain("enc-xyz");
    expect(verifyAuditChain(db).valid).toBe(true);
  });
});
