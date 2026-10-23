import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { SqliteDatabase } from '../db/client.js';
import { toPlainRow, withTransaction } from '../db/client.js';
import type { SecretsManager } from '../security/secrets.js';
import { ensureUserAccounts } from './ledger.js';
import { recordAuditLog } from './audit.js';

export type UserRole = 'player' | 'analyst' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
}

export interface SessionContext {
  sessionId: string;
  user: AuthUser;
  ip: string;
  userAgent: string;
  deviceFingerprint: string;
}

export interface AuthSignalSink {
  onFailedLogin(params: { userId?: string; email: string; ip: string; failedCount: number }): void;
  onAbnormalSessionChange(params: {
    userId: string;
    sessionId: string;
    ip: string;
    previousIp: string;
    userAgent: string;
    previousUserAgent: string;
  }): void;
  onRevokedTokenUse(params: { userId: string; sessionId: string; ip: string }): void;
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DUMMY_SALT_HEX = Buffer.alloc(16, 0x5a).toString('hex');

export class AuthService {
  constructor(
    private readonly db: SqliteDatabase,
    private readonly secrets: SecretsManager,
    private readonly signalSink?: AuthSignalSink
  ) {}

  private hashPassword(password: string, saltHex: string): Buffer {
    return scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  }

  private hashToken(rawToken: string): string {
    const { value: pepper } = this.secrets.getActiveKey('session_pepper');
    return createHash('sha256').update(`${pepper}:${rawToken}`, 'utf8').digest('hex');
  }

  register(params: {
    email: string;
    password: string;
    role?: UserRole;
    allowPrivilegedBootstrap?: boolean;
    correlationId: string;
  }): AuthUser {
    const normalizedEmail = params.email.trim().toLowerCase();
    if (params.password.length < 10) {
      throw new AuthError(400, 'WEAK_PASSWORD', 'Senha deve ter no mínimo 10 caracteres');
    }

    const assignedRole: UserRole =
      params.allowPrivilegedBootstrap && params.role ? params.role : 'player';

    return withTransaction(this.db, () => {
      const existing = toPlainRow<{ id: string }>(
        this.db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail)
      );
      if (existing) {
        throw new AuthError(409, 'EMAIL_EXISTS', 'E-mail já cadastrado');
      }

      const userId = `usr_${randomUUID()}`;
      const saltHex = randomBytes(16).toString('hex');
      const hashHex = this.hashPassword(params.password, saltHex).toString('hex');
      const now = new Date().toISOString();

      this.db
        .prepare(
          `INSERT INTO users (id, email, password_hash, password_salt, role, status, failed_login_count, locked_until, created_at)
           VALUES (?, ?, ?, ?, ?, 'ACTIVE', 0, NULL, ?)`
        )
        .run(userId, normalizedEmail, hashHex, saltHex, assignedRole, now);

      ensureUserAccounts(this.db, userId);

      recordAuditLog(this.db, {
        actorUserId: userId,
        action: 'USER_REGISTERED',
        resourceType: 'user',
        resourceId: userId,
        details: { role: assignedRole },
        correlationId: params.correlationId
      });

      return {
        id: userId,
        email: normalizedEmail,
        role: assignedRole,
        status: 'ACTIVE',
        createdAt: now
      };
    });
  }

  login(params: {
    email: string;
    password: string;
    ip: string;
    userAgent: string;
    deviceFingerprint?: string;
    correlationId: string;
  }): { token: string; sessionId: string; user: AuthUser } {
    const normalizedEmail = params.email.trim().toLowerCase();
    const userRow = toPlainRow<{
      id: string;
      email: string;
      password_hash: string;
      password_salt: string;
      role: UserRole;
      status: 'ACTIVE' | 'LOCKED';
      failed_login_count: number;
      locked_until: string | null;
      created_at: string;
    }>(this.db.prepare(`SELECT * FROM users WHERE email = ?`).get(normalizedEmail));

    if (!userRow) {
      // Equaliza custo computacional de scrypt para mitigar timing side-channel de enumeração de e-mail
      this.hashPassword(params.password, DUMMY_SALT_HEX);
      this.signalSink?.onFailedLogin({ email: normalizedEmail, ip: params.ip, failedCount: 1 });
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Credenciais inválidas');
    }

    const nowMs = Date.now();
    if (userRow.locked_until && new Date(userRow.locked_until).getTime() > nowMs) {
      this.signalSink?.onFailedLogin({
        userId: userRow.id,
        email: normalizedEmail,
        ip: params.ip,
        failedCount: userRow.failed_login_count
      });
      throw new AuthError(423, 'ACCOUNT_LOCKED', 'Conta temporariamente bloqueada por múltiplas falhas');
    }

    const computed = this.hashPassword(params.password, userRow.password_salt);
    const stored = Buffer.from(userRow.password_hash, 'hex');
    const passwordOk = computed.length === stored.length && timingSafeEqual(computed, stored);

    if (!passwordOk) {
      const nextCount = userRow.failed_login_count + 1;
      const lockedUntil =
        nextCount >= MAX_FAILED_LOGINS ? new Date(nowMs + LOCK_DURATION_MS).toISOString() : null;
      const nextStatus = lockedUntil ? 'LOCKED' : 'ACTIVE';
      this.db
        .prepare(`UPDATE users SET failed_login_count = ?, status = ?, locked_until = ? WHERE id = ?`)
        .run(nextCount, nextStatus, lockedUntil, userRow.id);

      this.signalSink?.onFailedLogin({
        userId: userRow.id,
        email: normalizedEmail,
        ip: params.ip,
        failedCount: nextCount
      });
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Credenciais inválidas');
    }

    const rawToken = `czs_${randomBytes(32).toString('hex')}`;
    const tokenHash = this.hashToken(rawToken);
    const sessionId = `ses_${randomUUID()}`;
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SESSION_TTL_MS).toISOString();
    const fp = params.deviceFingerprint ?? createHash('sha256').update(params.userAgent).digest('hex');

    withTransaction(this.db, () => {
      this.db
        .prepare(`UPDATE users SET failed_login_count = 0, status = 'ACTIVE', locked_until = NULL WHERE id = ?`)
        .run(userRow.id);

      this.db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, ip, user_agent, device_fingerprint, revoked, expires_at, created_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        )
        .run(sessionId, userRow.id, tokenHash, params.ip, params.userAgent, fp, expiresAt, nowIso, nowIso);

      recordAuditLog(this.db, {
        actorUserId: userRow.id,
        action: 'USER_LOGIN_SUCCESS',
        resourceType: 'session',
        resourceId: sessionId,
        details: { ip: params.ip },
        correlationId: params.correlationId
      });
    });

    return {
      token: rawToken,
      sessionId,
      user: {
        id: userRow.id,
        email: userRow.email,
        role: userRow.role,
        status: 'ACTIVE',
        createdAt: userRow.created_at
      }
    };
  }

  authenticateToken(params: {
    rawToken: string;
    ip: string;
    userAgent: string;
    deviceFingerprint?: string;
  }): SessionContext {
    const tokenHash = this.hashToken(params.rawToken);
    const row = toPlainRow<{
      session_id: string;
      user_id: string;
      ip: string;
      user_agent: string;
      device_fingerprint: string;
      revoked: number;
      expires_at: string;
      email: string;
      role: UserRole;
      user_status: 'ACTIVE' | 'LOCKED';
      user_created_at: string;
    }>(
      this.db
        .prepare(
          `SELECT
             s.id AS session_id,
             s.user_id,
             s.ip,
             s.user_agent,
             s.device_fingerprint,
             s.revoked,
             s.expires_at,
             u.email,
             u.role,
             u.status AS user_status,
             u.created_at AS user_created_at
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ?`
        )
        .get(tokenHash)
    );

    if (!row) {
      throw new AuthError(401, 'INVALID_TOKEN', 'Sessão inválida');
    }
    if (row.revoked === 1) {
      this.signalSink?.onRevokedTokenUse({
        userId: row.user_id,
        sessionId: row.session_id,
        ip: params.ip
      });
      throw new AuthError(401, 'TOKEN_REVOKED', 'Token revogado');
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      throw new AuthError(401, 'TOKEN_EXPIRED', 'Sessão expirada');
    }

    const currentFp =
      params.deviceFingerprint ?? createHash('sha256').update(params.userAgent).digest('hex');

    if (row.ip !== params.ip && (row.user_agent !== params.userAgent || row.device_fingerprint !== currentFp)) {
      this.signalSink?.onAbnormalSessionChange({
        userId: row.user_id,
        sessionId: row.session_id,
        ip: params.ip,
        previousIp: row.ip,
        userAgent: params.userAgent,
        previousUserAgent: row.user_agent
      });
    }

    this.db
      .prepare(`UPDATE sessions SET last_seen_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), row.session_id);

    return {
      sessionId: row.session_id,
      ip: params.ip,
      userAgent: params.userAgent,
      deviceFingerprint: currentFp,
      user: {
        id: row.user_id,
        email: row.email,
        role: row.role,
        status: row.user_status,
        createdAt: row.user_created_at
      }
    };
  }

  revokeSession(sessionId: string, actorUserId: string, correlationId: string): void {
    withTransaction(this.db, () => {
      this.db.prepare(`UPDATE sessions SET revoked = 1 WHERE id = ?`).run(sessionId);
      recordAuditLog(this.db, {
        actorUserId,
        action: 'SESSION_REVOKED',
        resourceType: 'session',
        resourceId: sessionId,
        correlationId
      });
    });
  }
}
