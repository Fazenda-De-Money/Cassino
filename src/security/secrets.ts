import { createHash, randomBytes } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRows, withTransaction } from '../db/client.js';

export type SecretScope =
  | 'session_pepper'
  | 'admin_stepup'
  | 'backup_hmac'
  | 'webhook:mock'
  | 'webhook:synthetic_bank'
  | 'webhook:webhook_test';

export type KeyStatus = 'ACTIVE' | 'GRACE' | 'REVOKED';

interface KeyMaterial {
  scope: SecretScope;
  kid: string;
  status: KeyStatus;
  value: string;
  fingerprintSha256: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface SecretKeySummary {
  scope: SecretScope;
  kid: string;
  status: KeyStatus;
  fingerprintSha256: string;
  createdAt: string;
  revokedAt: string | null;
}

function fingerprint(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function generateEphemeralSecret(): string {
  return `sim_only_${randomBytes(32).toString('hex')}`;
}

export class SecretsManager {
  private readonly keys = new Map<SecretScope, KeyMaterial[]>();
  private readonly db?: SqliteDatabase;

  constructor(options?: {
    db?: SqliteDatabase;
    env?: NodeJS.ProcessEnv;
    overrides?: Partial<Record<SecretScope, string>>;
  }) {
    this.db = options?.db;
    const env = options?.env ?? process.env;
    const overrides = options?.overrides ?? {};

    const scopeEnvMap: Record<SecretScope, string> = {
      session_pepper: 'CORE_ZERO_SESSION_PEPPER',
      admin_stepup: 'CORE_ZERO_ADMIN_STEPUP_SECRET',
      backup_hmac: 'CORE_ZERO_BACKUP_HMAC_SECRET',
      'webhook:mock': 'CORE_ZERO_WEBHOOK_SECRET_MOCK',
      'webhook:synthetic_bank': 'CORE_ZERO_WEBHOOK_SECRET_SYNTHETIC_BANK',
      'webhook:webhook_test': 'CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST'
    };

    for (const scope of Object.keys(scopeEnvMap) as SecretScope[]) {
      const envName = scopeEnvMap[scope];
      const raw = overrides[scope] ?? env[envName];
      const value = raw && raw.trim().length > 0 ? raw.trim() : generateEphemeralSecret();
      this.registerInitialKey(scope, 'v1', value);
    }
  }

  private registerInitialKey(scope: SecretScope, kid: string, value: string): void {
    const now = new Date().toISOString();
    const fp = fingerprint(value);
    const entry: KeyMaterial = {
      scope,
      kid,
      status: 'ACTIVE',
      value,
      fingerprintSha256: fp,
      createdAt: now,
      revokedAt: null
    };
    this.keys.set(scope, [entry]);
    this.persistMetadata(entry);
  }

  private persistMetadata(entry: KeyMaterial): void {
    if (!this.db) return;
    this.db
      .prepare(
        `INSERT INTO secret_keys (scope, kid, status, fingerprint_sha256, created_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(scope, kid) DO UPDATE SET
           status = excluded.status,
           fingerprint_sha256 = excluded.fingerprint_sha256,
           revoked_at = excluded.revoked_at`
      )
      .run(
        entry.scope,
        entry.kid,
        entry.status,
        entry.fingerprintSha256,
        entry.createdAt,
        entry.revokedAt
      );
  }

  getActiveKey(scope: SecretScope): { kid: string; value: string } {
    const list = this.keys.get(scope) ?? [];
    const active = list.find((item) => item.status === 'ACTIVE');
    if (!active) {
      throw new Error(`Nenhuma chave ACTIVE encontrada para escopo '${scope}'`);
    }
    return { kid: active.kid, value: active.value };
  }

  getVerifiableKeys(scope: SecretScope, preferredKid?: string): { kid: string; value: string }[] {
    const list = this.keys.get(scope) ?? [];
    const valid = list.filter((item) => item.status === 'ACTIVE' || item.status === 'GRACE');
    if (preferredKid) {
      return valid.filter((item) => item.kid === preferredKid).map((k) => ({ kid: k.kid, value: k.value }));
    }
    return valid.map((k) => ({ kid: k.kid, value: k.value }));
  }

  rotateKey(scope: SecretScope, newKid: string, newSecret?: string): SecretKeySummary {
    const secretValue = newSecret && newSecret.trim().length > 0 ? newSecret.trim() : generateEphemeralSecret();
    const list = this.keys.get(scope) ?? [];

    if (list.some((item) => item.kid === newKid)) {
      throw new Error(`kid '${newKid}' já existe no escopo '${scope}'`);
    }

    const now = new Date().toISOString();
    const run = () => {
      for (const existing of list) {
        if (existing.status === 'ACTIVE') {
          existing.status = 'GRACE';
          this.persistMetadata(existing);
        }
      }
      const created: KeyMaterial = {
        scope,
        kid: newKid,
        status: 'ACTIVE',
        value: secretValue,
        fingerprintSha256: fingerprint(secretValue),
        createdAt: now,
        revokedAt: null
      };
      list.unshift(created);
      this.keys.set(scope, list);
      this.persistMetadata(created);
      return {
        scope: created.scope,
        kid: created.kid,
        status: created.status,
        fingerprintSha256: created.fingerprintSha256,
        createdAt: created.createdAt,
        revokedAt: created.revokedAt
      };
    };

    return this.db ? withTransaction(this.db, run) : run();
  }

  revokeKey(scope: SecretScope, kid: string): SecretKeySummary {
    const list = this.keys.get(scope) ?? [];
    const target = list.find((item) => item.kid === kid);
    if (!target) {
      throw new Error(`kid '${kid}' não encontrado no escopo '${scope}'`);
    }
    if (target.status === 'ACTIVE') {
      throw new Error(`Não é permitido revogar diretamente a chave ACTIVE '${kid}'; rotacione antes.`);
    }
    target.status = 'REVOKED';
    target.revokedAt = new Date().toISOString();
    this.persistMetadata(target);
    return {
      scope: target.scope,
      kid: target.kid,
      status: target.status,
      fingerprintSha256: target.fingerprintSha256,
      createdAt: target.createdAt,
      revokedAt: target.revokedAt
    };
  }

  listSummaries(scope?: SecretScope): SecretKeySummary[] {
    if (this.db) {
      const rows = scope
        ? this.db
            .prepare(
              `SELECT scope, kid, status, fingerprint_sha256, created_at, revoked_at
               FROM secret_keys WHERE scope = ? ORDER BY created_at DESC`
            )
            .all(scope)
        : this.db
            .prepare(
              `SELECT scope, kid, status, fingerprint_sha256, created_at, revoked_at
               FROM secret_keys ORDER BY scope, created_at DESC`
            )
            .all();
      return toPlainRows<{
        scope: SecretScope;
        kid: string;
        status: KeyStatus;
        fingerprint_sha256: string;
        created_at: string;
        revoked_at: string | null;
      }>(rows).map((r) => ({
        scope: r.scope,
        kid: r.kid,
        status: r.status,
        fingerprintSha256: r.fingerprint_sha256,
        createdAt: r.created_at,
        revokedAt: r.revoked_at
      }));
    }

    const all: SecretKeySummary[] = [];
    for (const [k, items] of this.keys.entries()) {
      if (scope && k !== scope) continue;
      for (const item of items) {
        all.push({
          scope: item.scope,
          kid: item.kid,
          status: item.status,
          fingerprintSha256: item.fingerprintSha256,
          createdAt: item.createdAt,
          revokedAt: item.revokedAt
        });
      }
    }
    return all;
  }
}
