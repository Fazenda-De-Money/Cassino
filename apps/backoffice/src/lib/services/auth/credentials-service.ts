import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { hashPassword, validatePasswordStrength, verifyAgainstDummy, verifyPassword } from "@/lib/security/argon2";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { type SessionContext, signAccessToken, verifyAccessToken } from "@/lib/security/jwt";
import { checkRateLimit, clearRateLimit, recordRateLimitFailure } from "@/lib/security/rate-limit";
import { isAdminRole } from "@/lib/security/rbac";
import { decryptMfaSecret } from "@/lib/security/mfa-crypto";
import { assertSafeText } from "@/lib/security/sanitize";
import { verifyTotpCode } from "@/lib/security/totp";
import {
  createFreshSession,
  type IssuedSessionTokens,
  ServiceError,
} from "@/lib/services/auth/session-tokens";
import type { Role, UserStatus } from "@/lib/types";

function buildAutoSyntheticHandle(displayName: string, email: string): string {
  const cleanName = displayName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^[_.-]+|[_.-]+$/g, "")
    .slice(0, 24);
  if (cleanName.length >= 3) return cleanName;
  const emailLocal = (email.split("@")[0] ?? "user")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^[_.-]+|[_.-]+$/g, "")
    .slice(0, 20);
  if (emailLocal.length >= 3) return emailLocal;
  return `usr_${crypto.randomBytes(3).toString("hex")}`;
}

export function registerPlayer(
  input: {
    email: string;
    syntheticHandle?: string;
    displayName: string;
    password: string;
    declaredBirthYear?: number;
    regionCode?: string;
  },
  meta: { ipHash: string; uaHash: string; uaLabel: string },
): IssuedSessionTokens {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const displayName = assertSafeText(input.displayName, "displayName");

  const currentYear = new Date().getUTCFullYear();
  if (input.declaredBirthYear !== undefined && currentYear - input.declaredBirthYear < 18) {
    throw new ServiceError(400, "UNDERAGE_RESTRICTED", "Cadastro experimental restrito a maiores de 18 anos.");
  }
  const birthYearToStore = input.declaredBirthYear ?? 0;
  const regionCode = input.regionCode ?? "BR-LAB";
  const initialAgeStatus = input.declaredBirthYear !== undefined ? "VERIFIED_18_PLUS" : "PENDING";

  const pwError = validatePasswordStrength(input.password, [email, displayName]);
  if (pwError) {
    throw new ServiceError(400, "WEAK_PASSWORD", pwError);
  }

  let handle: string;
  if (input.syntheticHandle && input.syntheticHandle.trim().length > 0) {
    handle = assertSafeText(input.syntheticHandle, "syntheticHandle").toLowerCase();
    const dup = db
      .prepare("SELECT id FROM users WHERE email = ? OR synthetic_handle = ?")
      .get(email, handle) as { id: string } | undefined;
    if (dup) {
      throw new ServiceError(409, "ACCOUNT_CONFLICT", "E-mail ou identificador sintético já cadastrado.");
    }
  } else {
    const emailDup = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
    if (emailDup) {
      throw new ServiceError(409, "ACCOUNT_CONFLICT", "E-mail já cadastrado.");
    }
    const baseHandle = buildAutoSyntheticHandle(displayName, email);
    handle = baseHandle;
    let attempt = 0;
    while (db.prepare("SELECT id FROM users WHERE synthetic_handle = ?").get(handle)) {
      attempt += 1;
      const suffix = crypto.randomBytes(2).toString("hex");
      handle = `${baseHandle.slice(0, 27)}_${suffix}`;
      if (attempt > 10) {
        handle = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
        break;
      }
    }
  }

  const userId = `usr_${crypto.randomUUID()}`;
  const walletId = `wal_${userId}`;
  const pwHash = hashPassword(input.password);
  const now = new Date().toISOString();

  return runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO users (
        id, email, synthetic_handle, display_name, password_hash, role, status,
        declared_birth_year, region_code, locale, timezone, mfa_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'PLAYER', 'ACTIVE', ?, ?, 'pt-BR', 'America/Sao_Paulo', 0, ?, ?)`,
    ).run(userId, email, handle, displayName, pwHash, birthYearToStore, regionCode, now, now);

    db.prepare(
      `INSERT INTO user_privacy_settings (
        user_id, marketing_opt_in, analytics_opt_in, personalized_offers_opt_in, session_anomaly_alerts, updated_at
      ) VALUES (?, 0, 0, 0, 1, ?)`,
    ).run(userId, now);

    db.prepare(
      `INSERT INTO user_limits (
        user_id, daily_credit_limit, weekly_credit_limit, monthly_credit_limit,
        session_minutes_limit, reality_check_minutes, updated_at
      ) VALUES (?, 1000, 5000, 15000, 120, 30, ?)`,
    ).run(userId, now);

    const kycRef = `SYN-ID-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    db.prepare(
      `INSERT INTO user_verifications (
        user_id, kyc_status, kyc_synthetic_ref, age_status, eligibility_status,
        risk_score, risk_tier, risk_factors_json, updated_at
      ) VALUES (?, 'PENDING_SIMULATED', ?, ?, 'ELIGIBLE', 15, 'LOW', '["NEW_SYNTHETIC_ACCOUNT"]', ?)`,
    ).run(userId, kycRef, initialAgeStatus, now);

    db.prepare(
      `INSERT INTO virtual_wallets (id, user_id, currency, available_credits, locked_credits, updated_at)
       VALUES (?, ?, 'VCR', 500, 0, ?)`,
    ).run(walletId, userId, now);

    db.prepare(
      `INSERT INTO ledger_entries (id, wallet_id, user_id, entry_type, amount_credits, balance_after, status, reference_id, created_at)
       VALUES (?, ?, ?, 'CREDIT_GRANT_LAB', 500, 500, 'CONFIRMED', ?, ?)`,
    ).run(`led_${crypto.randomUUID()}`, walletId, userId, `SIGNUP-LAB-${userId.slice(0, 12)}`, now);

    db.prepare(
      `INSERT INTO reward_wallets (user_id, points_balance, lifetime_granted, lifetime_revoked, lifetime_expired, updated_at)
       VALUES (?, 0, 0, 0, 0, ?)`,
    ).run(userId, now);

    const tokens = createFreshSession(
      db,
      {
        id: userId,
        email,
        synthetic_handle: handle,
        display_name: displayName,
        role: "PLAYER",
        status: "ACTIVE",
        mfa_enabled: 0,
      },
      { ...meta, mfaVerified: false, sessionScope: "PLAYER" },
    );

    logAuditEvent(db, {
      actorId: userId,
      actorRole: "PLAYER",
      sessionId: tokens.sessionId,
      action: "PLAYER_REGISTERED",
      resourceType: "user",
      resourceId: userId,
      outcome: "SUCCESS",
      ipHash: meta.ipHash,
      after: { email, syntheticHandle: handle, role: "PLAYER" },
    });

    return tokens;
  });
}

export function loginUser(
  input: { email: string; password: string; totpCode?: string },
  meta: { ipHash: string; uaHash: string; uaLabel: string },
  context: SessionContext = "ADMIN",
): { mfaRequired: true; mfaChallengeToken: string } | { mfaRequired: false; tokens: IssuedSessionTokens } {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const acctBucket = `login:acct:${email}`;
  const ipBucket = `login:ip:${meta.ipHash}`;

  const acctLimit = checkRateLimit(db, acctBucket);
  const ipLimit = checkRateLimit(db, ipBucket);
  if (!acctLimit.allowed || !ipLimit.allowed) {
    throw new ServiceError(
      429,
      "RATE_LIMITED",
      "Muitas tentativas falhas de autenticação. Aguarde antes de tentar novamente.",
      { retryAfterSeconds: Math.max(acctLimit.retryAfterSeconds, ipLimit.retryAfterSeconds) },
    );
  }

  const user = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, password_hash, role, status,
              mfa_enabled, mfa_secret_enc, mfa_last_step
       FROM users WHERE email = ?`,
    )
    .get(email) as
    | {
        id: string;
        email: string;
        synthetic_handle: string;
        display_name: string;
        password_hash: string;
        role: Role;
        status: UserStatus;
        mfa_enabled: number;
        mfa_secret_enc: string | null;
        mfa_last_step: number | null;
      }
    | undefined;

  if (!user) {
    verifyAgainstDummy(input.password);
    const failAcct = recordRateLimitFailure(db, acctBucket);
    const failIp = recordRateLimitFailure(db, ipBucket, 4);
    if (failAcct.locked || failIp.locked) {
      emitSecurityAlert(db, {
        severity: "HIGH",
        alertType: "BRUTE_FORCE_DETECTED",
        ipHash: meta.ipHash,
        summary: `Bloqueio por força bruta detectado para identificador ${email}.`,
        details: { acctAttempts: failAcct.attempts, ipAttempts: failIp.attempts },
      });
      throw new ServiceError(429, "RATE_LIMITED", "Conta temporariamente bloqueada por excesso de tentativas.", {
        retryAfterSeconds: Math.max(failAcct.retryAfterSeconds, failIp.retryAfterSeconds),
      });
    }
    throw new ServiceError(401, "INVALID_CREDENTIALS", "Credenciais inválidas.");
  }

  if (!verifyPassword(input.password, user.password_hash)) {
    const failAcct = recordRateLimitFailure(db, acctBucket);
    const failIp = recordRateLimitFailure(db, ipBucket, 4);
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "LOGIN_FAILED",
      resourceType: "user",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash: meta.ipHash,
    });
    if (failAcct.locked || failIp.locked) {
      emitSecurityAlert(db, {
        severity: "HIGH",
        alertType: "BRUTE_FORCE_DETECTED",
        userId: user.id,
        ipHash: meta.ipHash,
        summary: `Força bruta detectada contra ${user.synthetic_handle}.`,
        details: { acctAttempts: failAcct.attempts, ipAttempts: failIp.attempts },
      });
      throw new ServiceError(429, "RATE_LIMITED", "Muitas tentativas falhas. Bloqueio temporário aplicado.", {
        retryAfterSeconds: Math.max(failAcct.retryAfterSeconds, failIp.retryAfterSeconds),
      });
    }
    throw new ServiceError(401, "INVALID_CREDENTIALS", "Credenciais inválidas.");
  }

  if (user.status !== "ACTIVE") {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "LOGIN_BLOCKED_STATUS",
      resourceType: "user",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash: meta.ipHash,
      after: { status: user.status },
    });
    throw new ServiceError(403, "ACCOUNT_RESTRICTED", `Acesso bloqueado: conta em estado ${user.status}.`);
  }

  if (context === "ADMIN" && !isAdminRole(user.role)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "ADMIN_LOGIN_DENIED_PLAYER",
      resourceType: "auth",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash: meta.ipHash,
    });
    throw new ServiceError(403, "FORBIDDEN_ADMIN_ONLY", "Contas de jogador não podem acessar o Backoffice.");
  }

  if (context === "PLAYER" && isAdminRole(user.role)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "PLAYER_LOGIN_DENIED_ADMIN",
      resourceType: "auth",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash: meta.ipHash,
    });
    throw new ServiceError(
      403,
      "ADMIN_ROLE_FORBIDDEN_IN_PLAYER",
      "Contas administrativas devem autenticar-se em admin.localhost.",
    );
  }

  if (context === "ADMIN" && (user.mfa_enabled !== 1 || !user.mfa_secret_enc)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      action: "ADMIN_MFA_ENROLLMENT_REQUIRED",
      resourceType: "user",
      resourceId: user.id,
      outcome: "DENIED",
      ipHash: meta.ipHash,
    });
    throw new ServiceError(
      403,
      "ADMIN_MFA_REQUIRED",
      "MFA obrigatória não configurada para este operador administrativo.",
    );
  }

  let mfaVerified = false;
  if (user.mfa_enabled === 1 && user.mfa_secret_enc) {
    if (!input.totpCode) {
      clearRateLimit(db, acctBucket);
      const challengeToken = signAccessToken(
        { sub: user.id, sid: "mfa_pending", jti: `mfa_${crypto.randomUUID()}`, role: user.role },
        300,
        context,
      );
      return { mfaRequired: true, mfaChallengeToken: challengeToken };
    }
    const mfaBucket = `mfa:${user.id}`;
    const mfaLimit = checkRateLimit(db, mfaBucket);
    if (!mfaLimit.allowed) {
      throw new ServiceError(429, "RATE_LIMITED", "Muitas tentativas falhas de MFA. Aguarde antes de tentar novamente.", {
        retryAfterSeconds: mfaLimit.retryAfterSeconds,
      });
    }
    const { secret: plainTotp } = decryptMfaSecret(user.mfa_secret_enc, user.id);
    const totpCheck = verifyTotpCode(plainTotp, input.totpCode, user.mfa_last_step);
    if (!totpCheck.valid || totpCheck.matchedStep === null) {
      const mfaFail = recordRateLimitFailure(db, mfaBucket);
      logAuditEvent(db, {
        actorId: user.id,
        actorRole: user.role,
        action: "LOGIN_MFA_FAILED",
        resourceType: "user",
        resourceId: user.id,
        outcome: "DENIED",
        ipHash: meta.ipHash,
      });
      if (mfaFail.locked) {
        emitSecurityAlert(db, {
          severity: "HIGH",
          alertType: "MFA_BRUTE_FORCE_DETECTED",
          userId: user.id,
          ipHash: meta.ipHash,
          summary: `Força bruta de código MFA detectada contra ${user.synthetic_handle}.`,
          details: { attempts: mfaFail.attempts },
        });
        throw new ServiceError(429, "RATE_LIMITED", "MFA bloqueado temporariamente por excesso de tentativas.", {
          retryAfterSeconds: mfaFail.retryAfterSeconds,
        });
      }
      throw new ServiceError(401, "INVALID_MFA_CODE", "Código TOTP inválido ou já utilizado.");
    }
    clearRateLimit(db, mfaBucket);
    db.prepare("UPDATE users SET mfa_last_step = ? WHERE id = ?").run(totpCheck.matchedStep, user.id);
    mfaVerified = true;
  }

  clearRateLimit(db, acctBucket);
  clearRateLimit(db, ipBucket);

  const tokens = runInTransaction(db, () => {
    const issued = createFreshSession(db, user, { ...meta, mfaVerified, sessionScope: context });
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: issued.sessionId,
      action: "LOGIN_SUCCESS",
      resourceType: "session",
      resourceId: issued.sessionId,
      outcome: "SUCCESS",
      ipHash: meta.ipHash,
      after: { mfaVerified, sessionScope: context },
    });
    return issued;
  });

  return { mfaRequired: false, tokens };
}

export function verifyMfaLoginChallenge(
  challengeToken: string,
  totpCode: string,
  meta: { ipHash: string; uaHash: string; uaLabel: string },
  context: SessionContext = "ADMIN",
): IssuedSessionTokens {
  const db = getDb();
  const payload = verifyAccessToken(challengeToken, context);
  if (!payload || payload.sid !== "mfa_pending") {
    throw new ServiceError(401, "INVALID_MFA_CHALLENGE", "Desafio MFA inválido ou expirado.");
  }

  const mfaBucket = `mfa:${payload.sub}`;
  const mfaLimit = checkRateLimit(db, mfaBucket);
  if (!mfaLimit.allowed) {
    throw new ServiceError(429, "RATE_LIMITED", "Muitas tentativas falhas de MFA. Aguarde antes de tentar novamente.", {
      retryAfterSeconds: mfaLimit.retryAfterSeconds,
    });
  }

  type ChallengeOutcome =
    | { ok: true; tokens: IssuedSessionTokens }
    | { ok: false; status: number; code: string; message: string; extra?: Record<string, unknown> };

  const outcome = runInTransaction<ChallengeOutcome>(db, () => {
    const alreadyUsed = db.prepare("SELECT jti FROM used_mfa_challenges WHERE jti = ?").get(payload.jti);
    if (alreadyUsed) {
      return { ok: false, status: 401, code: "MFA_CHALLENGE_ALREADY_USED", message: "Desafio MFA já utilizado." };
    }

    const user = db
      .prepare(
        `SELECT id, email, synthetic_handle, display_name, role, status, mfa_enabled, mfa_secret_enc, mfa_last_step
         FROM users WHERE id = ?`,
      )
      .get(payload.sub) as
      | {
          id: string;
          email: string;
          synthetic_handle: string;
          display_name: string;
          role: Role;
          status: UserStatus;
          mfa_enabled: number;
          mfa_secret_enc: string | null;
          mfa_last_step: number | null;
        }
      | undefined;

    if (!user || user.status !== "ACTIVE" || user.mfa_enabled !== 1 || !user.mfa_secret_enc) {
      return { ok: false, status: 403, code: "MFA_NOT_AVAILABLE", message: "Conta indisponível para validação MFA." };
    }
    if ((context === "ADMIN" && !isAdminRole(user.role)) || (context === "PLAYER" && isAdminRole(user.role))) {
      return { ok: false, status: 403, code: "CONTEXT_ROLE_MISMATCH", message: "Desafio MFA incompatível com o domínio." };
    }

    const { secret: plainTotp } = decryptMfaSecret(user.mfa_secret_enc, user.id);
    const totpCheck = verifyTotpCode(plainTotp, totpCode, user.mfa_last_step);
    if (!totpCheck.valid || totpCheck.matchedStep === null) {
      const mfaFail = recordRateLimitFailure(db, mfaBucket);
      logAuditEvent(db, {
        actorId: user.id,
        actorRole: user.role,
        action: "LOGIN_MFA_FAILED",
        resourceType: "user",
        resourceId: user.id,
        outcome: "DENIED",
        ipHash: meta.ipHash,
      });
      if (mfaFail.locked) {
        emitSecurityAlert(db, {
          severity: "HIGH",
          alertType: "MFA_BRUTE_FORCE_DETECTED",
          userId: user.id,
          ipHash: meta.ipHash,
          summary: `Força bruta de código MFA detectada contra ${user.synthetic_handle}.`,
          details: { attempts: mfaFail.attempts },
        });
        return {
          ok: false,
          status: 429,
          code: "RATE_LIMITED",
          message: "MFA bloqueado temporariamente por excesso de tentativas.",
          extra: { retryAfterSeconds: mfaFail.retryAfterSeconds },
        };
      }
      return { ok: false, status: 401, code: "INVALID_MFA_CODE", message: "Código TOTP inválido ou já utilizado." };
    }

    db.prepare("INSERT INTO used_mfa_challenges (jti, used_at) VALUES (?, ?)").run(
      payload.jti,
      new Date().toISOString(),
    );
    clearRateLimit(db, mfaBucket);
    db.prepare("UPDATE users SET mfa_last_step = ? WHERE id = ?").run(totpCheck.matchedStep, user.id);
    const issued = createFreshSession(db, user, { ...meta, mfaVerified: true, sessionScope: context });
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: issued.sessionId,
      action: "LOGIN_MFA_VERIFIED",
      resourceType: "session",
      resourceId: issued.sessionId,
      outcome: "SUCCESS",
      ipHash: meta.ipHash,
    });
    return { ok: true, tokens: issued };
  });

  if (!outcome.ok) {
    throw new ServiceError(outcome.status, outcome.code, outcome.message, outcome.extra);
  }
  return outcome.tokens;
}
