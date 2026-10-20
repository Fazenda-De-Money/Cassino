import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { verifyPassword } from "@/lib/security/argon2";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { assertSafeText, validateSyntheticKycRef } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor } from "@/lib/types";

export function getPlayerActivity(userId: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, created_at, action, resource_type, resource_id, outcome, justification
       FROM audit_logs WHERE actor_id = ? ORDER BY seq DESC LIMIT 50`,
    )
    .all(userId);
}

export function getPlayerWallet(userId: string) {
  const db = getDb();
  const wallet = db
    .prepare("SELECT id, user_id, currency, available_credits, locked_credits, updated_at FROM virtual_wallets WHERE user_id = ?")
    .get(userId);
  const rewardWallet = db
    .prepare("SELECT points_balance, lifetime_granted, lifetime_revoked, lifetime_expired, updated_at FROM reward_wallets WHERE user_id = ?")
    .get(userId);
  return { wallet, rewardWallet };
}

export function getPlayerTransactions(userId: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, entry_type, amount_credits, balance_after, status, reference_id, created_at
       FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    )
    .all(userId);
}

export function getPlayerRounds(userId: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, game_code, game_name, wager_credits, payout_credits, outcome, provably_fair_hash, status, settled_at
       FROM game_rounds WHERE user_id = ? ORDER BY settled_at DESC LIMIT 100`,
    )
    .all(userId);
}

export function getPrivacySettings(userId: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM user_privacy_settings WHERE user_id = ?").get(userId);
}

export function updatePrivacySettings(
  actor: AuthenticatedActor,
  input: {
    marketingOptIn?: boolean;
    analyticsOptIn?: boolean;
    personalizedOffersOptIn?: boolean;
    sessionAnomalyAlerts?: boolean;
  },
  ipHash: string,
) {
  const db = getDb();
  const cur = db.prepare("SELECT * FROM user_privacy_settings WHERE user_id = ?").get(actor.id) as
    | Record<string, number>
    | undefined;
  if (!cur) throw new ServiceError(404, "PRIVACY_RECORD_NOT_FOUND", "Preferências de privacidade não encontradas.");
  const next = {
    marketing_opt_in: input.marketingOptIn !== undefined ? (input.marketingOptIn ? 1 : 0) : cur.marketing_opt_in,
    analytics_opt_in: input.analyticsOptIn !== undefined ? (input.analyticsOptIn ? 1 : 0) : cur.analytics_opt_in,
    personalized_offers_opt_in:
      input.personalizedOffersOptIn !== undefined ? (input.personalizedOffersOptIn ? 1 : 0) : cur.personalized_offers_opt_in,
    session_anomaly_alerts:
      input.sessionAnomalyAlerts !== undefined ? (input.sessionAnomalyAlerts ? 1 : 0) : cur.session_anomaly_alerts,
  };
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      `UPDATE user_privacy_settings
       SET marketing_opt_in = ?, analytics_opt_in = ?, personalized_offers_opt_in = ?, session_anomaly_alerts = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(
      next.marketing_opt_in,
      next.analytics_opt_in,
      next.personalized_offers_opt_in,
      next.session_anomaly_alerts,
      now,
      actor.id,
    );
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_PRIVACY_UPDATED",
      resourceType: "user_privacy_settings",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      after: next,
    });
  });
  return getPrivacySettings(actor.id);
}

export function getPlayerLimits(userId: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM user_limits WHERE user_id = ?").get(userId);
}

export function updatePlayerLimits(
  actor: AuthenticatedActor,
  input: {
    dailyCreditLimit: number;
    weeklyCreditLimit: number;
    monthlyCreditLimit: number;
    sessionMinutesLimit: number;
    realityCheckMinutes: number;
  },
  ipHash: string,
) {
  const db = getDb();
  const cur = db.prepare("SELECT * FROM user_limits WHERE user_id = ?").get(actor.id) as
    | {
        daily_credit_limit: number;
        weekly_credit_limit: number;
        monthly_credit_limit: number;
        session_minutes_limit: number;
        reality_check_minutes: number;
      }
    | undefined;
  if (!cur) throw new ServiceError(404, "LIMITS_RECORD_NOT_FOUND", "Limites do usuário não encontrados.");
  if (input.weeklyCreditLimit < input.dailyCreditLimit || input.monthlyCreditLimit < input.weeklyCreditLimit) {
    throw new ServiceError(400, "INVALID_LIMIT_HIERARCHY", "Os limites devem obedecer diário <= semanal <= mensal.");
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const isIncrease =
    input.dailyCreditLimit > cur.daily_credit_limit ||
    input.weeklyCreditLimit > cur.weekly_credit_limit ||
    input.monthlyCreditLimit > cur.monthly_credit_limit;

  const appliedDaily = Math.min(cur.daily_credit_limit, input.dailyCreditLimit);
  const appliedWeekly = Math.min(cur.weekly_credit_limit, input.weeklyCreditLimit);
  const appliedMonthly = Math.min(cur.monthly_credit_limit, input.monthlyCreditLimit);
  const coolingOffAt = isIncrease ? new Date(now.getTime() + 24 * 3600 * 1000).toISOString() : null;

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE user_limits
       SET daily_credit_limit = ?, weekly_credit_limit = ?, monthly_credit_limit = ?,
           session_minutes_limit = ?, reality_check_minutes = ?,
           pending_daily_limit = ?, pending_weekly_limit = ?, pending_monthly_limit = ?, pending_effective_at = ?,
           updated_at = ?
       WHERE user_id = ?`,
    ).run(
      appliedDaily,
      appliedWeekly,
      appliedMonthly,
      input.sessionMinutesLimit,
      input.realityCheckMinutes,
      isIncrease ? input.dailyCreditLimit : null,
      isIncrease ? input.weeklyCreditLimit : null,
      isIncrease ? input.monthlyCreditLimit : null,
      coolingOffAt,
      nowIso,
      actor.id,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: isIncrease ? "PAM_LIMIT_INCREASE_COOLING_OFF" : "PAM_LIMIT_REDUCED_IMMEDIATE",
      resourceType: "user_limits",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      before: cur,
      after: { ...input, coolingOffApplied: isIncrease, pendingEffectiveAt: coolingOffAt },
    });
  });

  return getPlayerLimits(actor.id);
}

export function triggerVoluntarySuspension(actor: AuthenticatedActor, days: number, reason: string, ipHash: string) {
  const db = getDb();
  const safeReason = assertSafeText(reason, "reason");
  const now = new Date();
  const nowIso = now.toISOString();
  const untilIso = new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();

  runInTransaction(db, () => {
    db.prepare("UPDATE users SET status = 'VOLUNTARY_SUSPENDED', suspended_until = ?, updated_at = ? WHERE id = ?").run(
      untilIso,
      nowIso,
      actor.id,
    );
    db.prepare(
      "UPDATE user_verifications SET eligibility_status = 'SUSPENDED', updated_at = ? WHERE user_id = ?",
    ).run(nowIso, actor.id);
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'VOLUNTARY_SUSPENSION', revoked_by = ? WHERE user_id = ?",
    ).run(nowIso, actor.id, actor.id);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
      nowIso,
      actor.id,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_VOLUNTARY_SUSPENSION",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      justification: safeReason,
      ipHash,
      after: { status: "VOLUNTARY_SUSPENDED", suspendedUntil: untilIso },
    });
  });

  return { status: "VOLUNTARY_SUSPENDED", suspendedUntil: untilIso };
}

export function triggerSelfExclusion(actor: AuthenticatedActor, days: number, reason: string, ipHash: string) {
  const db = getDb();
  const safeReason = assertSafeText(reason, "reason");
  const now = new Date();
  const nowIso = now.toISOString();
  const untilIso = new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();

  runInTransaction(db, () => {
    db.prepare("UPDATE users SET status = 'SELF_EXCLUDED', self_excluded_until = ?, updated_at = ? WHERE id = ?").run(
      untilIso,
      nowIso,
      actor.id,
    );
    db.prepare(
      "UPDATE user_verifications SET eligibility_status = 'SELF_EXCLUDED', risk_tier = 'HIGH', updated_at = ? WHERE user_id = ?",
    ).run(nowIso, actor.id);
    db.prepare(
      "UPDATE reward_grants SET status = 'REVOKED', revoked_by = ?, revoked_at = ?, revocation_reason = 'SELF_EXCLUSION' WHERE user_id = ? AND status = 'PENDING_APPROVAL'",
    ).run(actor.id, nowIso, actor.id);
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'SELF_EXCLUSION', revoked_by = ? WHERE user_id = ?",
    ).run(nowIso, actor.id, actor.id);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
      nowIso,
      actor.id,
    );

    emitSecurityAlert(db, {
      severity: "MEDIUM",
      alertType: "SELF_EXCLUSION_ACTIVATED",
      userId: actor.id,
      actorId: actor.id,
      ipHash,
      summary: `Jogador ${actor.syntheticHandle} ativou autoexclusão por ${days} dias.`,
    });

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_SELF_EXCLUSION",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      justification: safeReason,
      ipHash,
      after: { status: "SELF_EXCLUDED", selfExcludedUntil: untilIso },
    });
  });

  return { status: "SELF_EXCLUDED", selfExcludedUntil: untilIso };
}

export function closeOwnAccount(actor: AuthenticatedActor, currentPassword: string, reason: string, ipHash: string) {
  const db = getDb();
  const safeReason = assertSafeText(reason, "reason");
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(actor.id) as
    | { password_hash: string }
    | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw new ServiceError(401, "INVALID_CURRENT_PASSWORD", "Senha atual incorreta para encerramento de conta.");
  }
  const now = new Date().toISOString();
  const anonSuffix = crypto.randomBytes(4).toString("hex");
  const pseudoEmail = `closed+${anonSuffix}@anonymized.igaming.test`;

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET status = 'CLOSED', closed_at = ?, display_name = 'Conta Encerrada', email = ?, updated_at = ?
       WHERE id = ?`,
    ).run(now, pseudoEmail, now, actor.id);
    db.prepare("UPDATE user_verifications SET eligibility_status = 'SUSPENDED', updated_at = ? WHERE user_id = ?").run(
      now,
      actor.id,
    );
    db.prepare(
      "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'ACCOUNT_CLOSED', revoked_by = ? WHERE user_id = ?",
    ).run(now, actor.id, actor.id);
    db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
      now,
      actor.id,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_ACCOUNT_CLOSED",
      resourceType: "user",
      resourceId: actor.id,
      outcome: "SUCCESS",
      justification: safeReason,
      ipHash,
      after: { status: "CLOSED", pseudonymized: true },
    });
  });

  return { status: "CLOSED", closedAt: now };
}

export function getSimulatedVerifications(userId: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM user_verifications WHERE user_id = ?").get(userId);
}

export function submitSimulatedVerification(
  actor: AuthenticatedActor,
  input: { kycSyntheticRef: string; declaredBirthYear: number; regionCode: string },
  ipHash: string,
) {
  const db = getDb();
  const check = validateSyntheticKycRef(input.kycSyntheticRef);
  if (!check.ok) {
    throw new ServiceError(400, "INVALID_SYNTHETIC_REF", check.reason || "Referência sintética inválida.");
  }

  const currentYear = new Date().getUTCFullYear();
  const age = currentYear - input.declaredBirthYear;
  const ageStatus = age >= 18 ? "VERIFIED_18_PLUS" : "UNDERAGE_BLOCKED";
  const restrictedRegions = new Set(["RESTRICTED-01", "RESTRICTED-02"]);
  const isRestricted = restrictedRegions.has(input.regionCode.toUpperCase());
  const eligibilityStatus = age < 18 || isRestricted ? "RESTRICTED_REGION" : "ELIGIBLE";

  const riskFactors: string[] = [];
  let riskScore = 10;
  if (age < 21) {
    riskScore += 15;
    riskFactors.push("YOUNG_ADULT_SYNTHETIC");
  }
  if (isRestricted) {
    riskScore += 55;
    riskFactors.push("RESTRICTED_REGION_SIMULATED");
  }
  const kycStatus = age < 18 ? "REJECTED_SIMULATED" : isRestricted ? "MANUAL_REVIEW" : "VERIFIED_SIMULATED";
  const riskTier = riskScore >= 75 ? "CRITICAL" : riskScore >= 50 ? "HIGH" : riskScore >= 25 ? "MEDIUM" : "LOW";
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare("UPDATE users SET declared_birth_year = ?, region_code = ?, updated_at = ? WHERE id = ?").run(
      input.declaredBirthYear,
      input.regionCode.toUpperCase(),
      now,
      actor.id,
    );
    db.prepare(
      `UPDATE user_verifications
       SET kyc_status = ?, kyc_synthetic_ref = ?, age_status = ?, eligibility_status = ?,
           risk_score = ?, risk_tier = ?, risk_factors_json = ?, reviewed_by = 'SIMULATED_ENGINE', reviewed_at = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(
      kycStatus,
      input.kycSyntheticRef.trim().toUpperCase(),
      ageStatus,
      eligibilityStatus,
      riskScore,
      riskTier,
      JSON.stringify(riskFactors.length ? riskFactors : ["SYNTHETIC_CHECK_PASSED"]),
      now,
      now,
      actor.id,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PAM_SIMULATED_VERIFICATION_RUN",
      resourceType: "user_verifications",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
      after: { kycStatus, ageStatus, eligibilityStatus, riskScore, riskTier },
    });
  });

  return getSimulatedVerifications(actor.id);
}
