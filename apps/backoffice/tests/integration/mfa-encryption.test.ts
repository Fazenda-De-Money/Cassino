import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { provisionFirstSuperAdmin } from "@/db/provision-admin";
import {
  decryptMfaSecret,
  encryptMfaSecret,
  isEncryptedMfaSecret,
  MfaCryptoError,
  migratePlaintextMfaSecrets,
  rotateEncryptedMfaSecrets,
} from "@/lib/security/mfa-crypto";
import { generateTotpCode, generateTotpSecret } from "@/lib/security/totp";
import { loginUser, registerPlayer } from "@/lib/services/auth/credentials-service";
import { enableMfa, setupMfaSecret } from "@/lib/services/pam/account-service";
import type { AuthenticatedActor } from "@/lib/types";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const META = { ipHash: "ip_mfa_test", uaHash: "ua_mfa_test", uaLabel: "vitest-mfa" };
const STRONG_PW = "FraseSecreta#Unica!2026";

describe("RR-06 — criptografia autenticada AES-256-GCM para mfa_secret_enc", () => {
  let dbFile = "";
  const k1 = crypto.randomBytes(32).toString("hex");
  const k2 = crypto.randomBytes(32).toString("hex");
  const savedKeys = process.env.IGC_MFA_ENCRYPTION_KEYS;
  const savedActive = process.env.IGC_MFA_ACTIVE_KEY_ID;
  const savedKey = process.env.IGC_MFA_ENCRYPTION_KEY;
  const savedNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-mfa-enc-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    process.env.IGC_MFA_ENCRYPTION_KEYS = `k1:${k1},k2:${k2}`;
    process.env.IGC_MFA_ACTIVE_KEY_ID = "k1";
    delete process.env.IGC_MFA_ENCRYPTION_KEY;
    resetDbForTests(dbFile);
  });

  afterEach(() => {
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
    if (savedKeys === undefined) delete process.env.IGC_MFA_ENCRYPTION_KEYS;
    else process.env.IGC_MFA_ENCRYPTION_KEYS = savedKeys;
    if (savedActive === undefined) delete process.env.IGC_MFA_ACTIVE_KEY_ID;
    else process.env.IGC_MFA_ACTIVE_KEY_ID = savedActive;
    if (savedKey === undefined) delete process.env.IGC_MFA_ENCRYPTION_KEY;
    else process.env.IGC_MFA_ENCRYPTION_KEY = savedKey;
    if (savedNodeEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
    else (process.env as Record<string, string | undefined>).NODE_ENV = savedNodeEnv;
  });

  it("armazena segredo cifrado no banco ao provisionar admin e no setup MFA do jogador", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const db = getDb();
    const { userId, otpauthUri } = provisionFirstSuperAdmin(db, {
      email: "admin.mfa@lab.invalid",
      displayName: "Admin MFA",
      password: STRONG_PW,
    });
    const plainAdmin = new URL(otpauthUri).searchParams.get("secret")!;
    const row = db.prepare("SELECT mfa_secret_enc FROM users WHERE id = ?").get(userId) as { mfa_secret_enc: string };
    expect(isEncryptedMfaSecret(row.mfa_secret_enc)).toBe(true);
    expect(row.mfa_secret_enc.startsWith("enc:v1:k1:")).toBe(true);
    expect(row.mfa_secret_enc).not.toContain(plainAdmin);

    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    const loginRes = loginUser({ email: "admin.mfa@lab.invalid", password: STRONG_PW, totpCode: generateTotpCode(plainAdmin) }, META, "ADMIN");
    expect(loginRes.mfaRequired).toBe(false);

    const reg = registerPlayer({ email: "player.mfa@lab.invalid", displayName: "Player MFA", password: STRONG_PW }, META);
    const playerActor: AuthenticatedActor = {
      id: reg.user.id,
      email: reg.user.email,
      syntheticHandle: reg.user.syntheticHandle,
      displayName: reg.user.displayName,
      role: reg.user.role,
      status: reg.user.status,
      requiresBirthYear: false,
      mfaEnabled: false,
      sessionId: reg.sessionId,
      familyId: reg.familyId,
      mfaVerified: false,
      csrfToken: reg.csrfToken,
      permissions: ["pam:self:read", "pam:self:write"],
    };
    const setup = setupMfaSecret(playerActor, META.ipHash);
    const pRow = db.prepare("SELECT mfa_secret_enc FROM users WHERE id = ?").get(playerActor.id) as { mfa_secret_enc: string };
    expect(isEncryptedMfaSecret(pRow.mfa_secret_enc)).toBe(true);
    expect(pRow.mfa_secret_enc).not.toContain(setup.secret);
    enableMfa(playerActor, generateTotpCode(setup.secret), META.ipHash);
  });

  it("migra registros legados em texto claro e rotaciona chaves k1 -> k2 sem vazamento em logs", () => {
    const db = getDb();
    const legacyUser = db.prepare("SELECT id, email FROM users WHERE role = 'ADMIN' LIMIT 1").get() as { id: string; email: string };
    const legacySecret = generateTotpSecret();
    db.prepare("UPDATE users SET mfa_secret_enc = ? WHERE id = ?").run(legacySecret, legacyUser.id);

    // Leitura sem migração falha fechado para plaintext legado
    expect(() => decryptMfaSecret(legacySecret, legacyUser.id)).toThrow(MfaCryptoError);

    // Resíduo antigo em espaço não alocado (como no banco RC-02 real): outra cópia em claro, apagada sem secure_delete.
    db.exec("PRAGMA secure_delete = OFF;");
    db.prepare("INSERT INTO env_settings (key, value, description, updated_by, updated_at) VALUES ('tmp_residue', ?, 'x', 'test', 'now')").run(legacySecret);
    db.prepare("DELETE FROM env_settings WHERE key = 'tmp_residue'").run();
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    expect(fs.readFileSync(dbFile).includes(Buffer.from(legacySecret))).toBe(true);

    const mig = migratePlaintextMfaSecrets(db, "usr_mig");
    expect(mig.migratedCount).toBe(1);
    expect(mig.residuePurged).toBe(true);
    // INTEGRATION-03: nenhuma cópia do segredo em claro sobra no arquivo nem no WAL após a migração.
    for (const f of [dbFile, `${dbFile}-wal`]) {
      if (fs.existsSync(f)) expect(fs.readFileSync(f).includes(Buffer.from(legacySecret))).toBe(false);
    }
    const afterMig = db.prepare("SELECT mfa_secret_enc FROM users WHERE id = ?").get(legacyUser.id) as { mfa_secret_enc: string };
    expect(afterMig.mfa_secret_enc.startsWith("enc:v1:k1:")).toBe(true);

    const rot = rotateEncryptedMfaSecrets(db, "k2", "usr_rot");
    expect(rot.activeKeyId).toBe("k2");
    expect(rot.rotatedCount).toBeGreaterThanOrEqual(1);
    const afterRot = db.prepare("SELECT mfa_secret_enc FROM users WHERE id = ?").get(legacyUser.id) as { mfa_secret_enc: string };
    expect(afterRot.mfa_secret_enc.startsWith("enc:v1:k2:")).toBe(true);
    expect(afterRot.mfa_secret_enc).not.toBe(afterMig.mfa_secret_enc);

    // Após remover k1 do keyring, segredos rotacionados continuam operando com k2
    process.env.IGC_MFA_ENCRYPTION_KEYS = `k2:${k2}`;
    process.env.IGC_MFA_ACTIVE_KEY_ID = "k2";
    const dec = decryptMfaSecret(afterRot.mfa_secret_enc, legacyUser.id);
    expect(dec.secret).toBe(legacySecret);
    expect(dec.keyId).toBe("k2");

    // Auditoria nunca armazena segredo nem chave
    const audits = db.prepare("SELECT after_json, justification FROM audit_logs").all() as Array<{ after_json: string | null; justification: string | null }>;
    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain(legacySecret);
    expect(serialized).not.toContain(k1);
    expect(serialized).not.toContain(k2);
  });

  it("rejeita chave incorreta, ciphertext adulterado, troca de userId (AAD) e ausência de chave em produção", () => {
    const secret = generateTotpSecret();
    const cipher = encryptMfaSecret(secret, "usr_a");
    expect(decryptMfaSecret(cipher, "usr_a").secret).toBe(secret);

    // 1. Troca de usuário (AAD mismatch)
    expect(() => decryptMfaSecret(cipher, "usr_b")).toThrow(/integridad|chave incorreta/i);

    // 2. Adulteração de ciphertext/tag
    const parts = cipher.split(":");
    parts[5] = `${parts[5].slice(0, -2)}AA`;
    expect(() => decryptMfaSecret(parts.join(":"), "usr_a")).toThrow(MfaCryptoError);

    // 3. Chave errada para o mesmo keyId
    const wrongK1 = crypto.randomBytes(32).toString("hex");
    process.env.IGC_MFA_ENCRYPTION_KEYS = `k1:${wrongK1}`;
    process.env.IGC_MFA_ACTIVE_KEY_ID = "k1";
    expect(() => decryptMfaSecret(cipher, "usr_a")).toThrow(MfaCryptoError);

    // 4. Fail-closed em produção sem chave externa
    delete process.env.IGC_MFA_ENCRYPTION_KEYS;
    delete process.env.IGC_MFA_ACTIVE_KEY_ID;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    expect(() => encryptMfaSecret(secret, "usr_a")).toThrow(/MFA_ENCRYPTION_KEY_REQUIRED|obrigatória em produção/i);
  });
});
