import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb, runInTransaction } from "@/db";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { randomTokenHex, type SessionContext, sha256Hex, signAccessToken } from "@/lib/security/jwt";
import type { Role, UserStatus } from "@/lib/types";

export class ServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function getSessionDurations(db: DatabaseSync): { idleMinutes: number; maxHours: number } {
  const rows = db
    .prepare("SELECT key, value FROM env_settings WHERE key IN ('session_idle_minutes', 'session_max_hours')")
    .all() as Array<{ key: string; value: string }>;
  const map = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return {
    idleMinutes: Number.isFinite(map.session_idle_minutes) && map.session_idle_minutes > 0 ? map.session_idle_minutes : 30,
    maxHours: Number.isFinite(map.session_max_hours) && map.session_max_hours > 0 ? map.session_max_hours : 12,
  };
}

export interface IssuedSessionTokens {
  sessionId: string;
  familyId: string;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  user: {
    id: string;
    email: string;
    syntheticHandle: string;
    displayName: string;
    role: Role;
    status: UserStatus;
    mfaEnabled: boolean;
  };
}

export function createFreshSession(
  db: DatabaseSync,
  user: {
    id: string;
    email: string;
    synthetic_handle: string;
    display_name: string;
    role: Role;
    status: UserStatus;
    mfa_enabled: number;
  },
  meta: { ipHash: string; uaHash: string; uaLabel: string; mfaVerified: boolean; sessionScope?: SessionContext },
): IssuedSessionTokens {
  const sessionScope: SessionContext = meta.sessionScope ?? (user.role === "PLAYER" ? "PLAYER" : "ADMIN");
  const { idleMinutes, maxHours } = getSessionDurations(db);
  const now = new Date();
  const nowIso = now.toISOString();
  const idleIso = new Date(now.getTime() + idleMinutes * 60 * 1000).toISOString();
  const maxIso = new Date(now.getTime() + maxHours * 3600 * 1000).toISOString();

  const sessionId = `ses_${crypto.randomUUID()}`;
  const familyId = `fam_${crypto.randomUUID()}`;
  const accessJti = `jti_${crypto.randomUUID()}`;
  const refreshToken = randomTokenHex(32);
  const refreshHash = sha256Hex(refreshToken);
  const csrfToken = randomTokenHex(24);

  db.prepare(
    `INSERT INTO sessions (
      id, user_id, family_id, generation, session_scope, access_jti, refresh_token_hash, csrf_token,
      mfa_verified, ip_hash, user_agent_hash, user_agent_label,
      created_at, last_active_at, idle_expires_at, expires_at
    ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sessionId,
    user.id,
    familyId,
    sessionScope,
    accessJti,
    refreshHash,
    csrfToken,
    meta.mfaVerified ? 1 : 0,
    meta.ipHash,
    meta.uaHash,
    meta.uaLabel,
    nowIso,
    nowIso,
    idleIso,
    maxIso,
  );

  db.prepare(
    `INSERT INTO refresh_token_history (token_hash, session_id, family_id, user_id, generation)
     VALUES (?, ?, ?, ?, 1)`,
  ).run(refreshHash, sessionId, familyId, user.id);

  const accessToken = signAccessToken(
    {
      sub: user.id,
      sid: sessionId,
      jti: accessJti,
      role: user.role,
    },
    900,
    sessionScope,
  );

  return {
    sessionId,
    familyId,
    accessToken,
    refreshToken,
    csrfToken,
    user: {
      id: user.id,
      email: user.email,
      syntheticHandle: user.synthetic_handle,
      displayName: user.display_name,
      role: user.role,
      status: user.status,
      mfaEnabled: user.mfa_enabled === 1,
    },
  };
}

export function refreshSession(
  rawRefreshToken: string,
  meta: { ipHash: string; expectedContext?: SessionContext },
): IssuedSessionTokens {
  const expectedContext: SessionContext = meta.expectedContext ?? "ADMIN";
  const db = getDb();
  const tokenHash = sha256Hex(rawRefreshToken);

  type RefreshOutcome =
    | { ok: true; tokens: IssuedSessionTokens }
    | { ok: false; status: number; code: string; message: string };

  const outcome = runInTransaction<RefreshOutcome>(db, () => {
    const hist = db
      .prepare("SELECT token_hash, session_id, family_id, user_id, generation, consumed_at, revoked_at FROM refresh_token_history WHERE token_hash = ?")
      .get(tokenHash) as
      | {
          token_hash: string;
          session_id: string;
          family_id: string;
          user_id: string;
          generation: number;
          consumed_at: string | null;
          revoked_at: string | null;
        }
      | undefined;

    if (!hist) {
      return { ok: false, status: 401, code: "INVALID_REFRESH_TOKEN", message: "Refresh token desconhecido." };
    }

    if (hist.consumed_at !== null || hist.revoked_at !== null) {
      const now = new Date().toISOString();
      db.prepare(
        "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'REFRESH_TOKEN_REUSE_DETECTED' WHERE family_id = ?",
      ).run(now, hist.family_id);
      db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id = ?").run(
        now,
        hist.family_id,
      );
      emitSecurityAlert(db, {
        severity: "CRITICAL",
        alertType: "REFRESH_TOKEN_REUSE_DETECTED",
        userId: hist.user_id,
        ipHash: meta.ipHash,
        summary: `Reuso de refresh token rotacionado na família ${hist.family_id}. Todas as sessões da família foram revogadas.`,
        details: { familyId: hist.family_id, generation: hist.generation },
      });
      logAuditEvent(db, {
        actorId: hist.user_id,
        action: "REFRESH_TOKEN_REUSE_REVOKED_FAMILY",
        resourceType: "session_family",
        resourceId: hist.family_id,
        outcome: "DENIED",
        ipHash: meta.ipHash,
      });
      return {
        ok: false,
        status: 401,
        code: "REFRESH_TOKEN_REUSE_DETECTED",
        message: "Reuso de token detectado. Família de sessões revogada.",
      };
    }

    const session = db
      .prepare(
        `SELECT id, user_id, family_id, generation, session_scope, mfa_verified, idle_expires_at, expires_at, revoked_at
         FROM sessions WHERE id = ?`,
      )
      .get(hist.session_id) as
      | {
          id: string;
          user_id: string;
          family_id: string;
          generation: number;
          session_scope: SessionContext;
          mfa_verified: number;
          idle_expires_at: string;
          expires_at: string;
          revoked_at: string | null;
        }
      | undefined;

    const nowMs = Date.now();
    if (
      !session ||
      session.session_scope !== expectedContext ||
      session.revoked_at !== null ||
      Date.parse(session.expires_at) <= nowMs ||
      Date.parse(session.idle_expires_at) <= nowMs
    ) {
      return { ok: false, status: 401, code: "SESSION_EXPIRED", message: "Sessão revogada, incompatível ou expirada." };
    }

    const user = db
      .prepare("SELECT id, email, synthetic_handle, display_name, role, status, mfa_enabled FROM users WHERE id = ?")
      .get(session.user_id) as
      | {
          id: string;
          email: string;
          synthetic_handle: string;
          display_name: string;
          role: Role;
          status: UserStatus;
          mfa_enabled: number;
        }
      | undefined;

    if (!user || user.status !== "ACTIVE") {
      return { ok: false, status: 403, code: "ACCOUNT_NOT_ACTIVE", message: "Conta inativa ou suspensa." };
    }
    if ((expectedContext === "PLAYER" && user.role !== "PLAYER") || (expectedContext === "ADMIN" && user.role === "PLAYER")) {
      return { ok: false, status: 403, code: "CONTEXT_ROLE_MISMATCH", message: "Contexto de sessão incompatível com o papel." };
    }

    const nextRefresh = randomTokenHex(32);
    const nextRefreshHash = sha256Hex(nextRefresh);
    const nextJti = `jti_${crypto.randomUUID()}`;
    const nextCsrf = randomTokenHex(24);
    const nextGen = session.generation + 1;
    const { idleMinutes } = getSessionDurations(db);
    const nowIso = new Date(nowMs).toISOString();
    const nextIdleIso = new Date(nowMs + idleMinutes * 60 * 1000).toISOString();

    const consumeRes = db
      .prepare(
        "UPDATE refresh_token_history SET consumed_at = ? WHERE token_hash = ? AND consumed_at IS NULL AND revoked_at IS NULL",
      )
      .run(nowIso, tokenHash);
    if (Number(consumeRes.changes) !== 1) {
      return {
        ok: false,
        status: 401,
        code: "REFRESH_TOKEN_REUSE_DETECTED",
        message: "Token já consumido concorrentemente.",
      };
    }
    db.prepare(
      `UPDATE sessions
       SET generation = ?, access_jti = ?, refresh_token_hash = ?, csrf_token = ?,
           last_active_at = ?, idle_expires_at = ?
       WHERE id = ?`,
    ).run(nextGen, nextJti, nextRefreshHash, nextCsrf, nowIso, nextIdleIso, session.id);
    db.prepare(
      `INSERT INTO refresh_token_history (token_hash, session_id, family_id, user_id, generation)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(nextRefreshHash, session.id, session.family_id, user.id, nextGen);

    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "REFRESH_TOKEN_ROTATED",
      resourceType: "session",
      resourceId: session.id,
      outcome: "SUCCESS",
      ipHash: meta.ipHash,
      after: { generation: nextGen },
    });

    const accessToken = signAccessToken(
      {
        sub: user.id,
        sid: session.id,
        jti: nextJti,
        role: user.role,
      },
      900,
      expectedContext,
    );

    return {
      ok: true,
      tokens: {
        sessionId: session.id,
        familyId: session.family_id,
        accessToken,
        refreshToken: nextRefresh,
        csrfToken: nextCsrf,
        user: {
          id: user.id,
          email: user.email,
          syntheticHandle: user.synthetic_handle,
          displayName: user.display_name,
          role: user.role,
          status: user.status,
          mfaEnabled: user.mfa_enabled === 1,
        },
      },
    };
  });

  if (!outcome.ok) {
    throw new ServiceError(outcome.status, outcome.code, outcome.message);
  }
  return outcome.tokens;
}

export function logoutSession(sessionId: string, userId: string, role: Role, ipHash: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'USER_LOGOUT', revoked_by = ? WHERE id = ? AND user_id = ?",
    ).run(now, userId, sessionId, userId);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE session_id = ?").run(
      now,
      sessionId,
    );
    logAuditEvent(db, {
      actorId: userId,
      actorRole: role,
      sessionId,
      action: "LOGOUT",
      resourceType: "session",
      resourceId: sessionId,
      outcome: "SUCCESS",
      ipHash,
    });
  });
}
