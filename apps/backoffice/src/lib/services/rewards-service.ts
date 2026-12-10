import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { assertSafeText, validateEthicalRewardRule } from "@/lib/security/sanitize";
import { maskEmailServer } from "@/lib/services/admin-service";
import { ServiceError } from "@/lib/services/auth-service";
import { createApprovalRequest, insertApprovalRequestTx } from "@/lib/services/maker-checker-service";
import type { AuthenticatedActor } from "@/lib/types";

export function listRewardsOverview() {
  const db = getDb();
  const catalog = db.prepare("SELECT * FROM reward_catalog ORDER BY created_at DESC").all();
  const rules = db.prepare("SELECT * FROM reward_rules ORDER BY rule_code ASC, version DESC").all();
  const campaigns = db
    .prepare(
      `SELECT c.*, r.rule_code, r.version as rule_version, r.points_amount, cat.title as catalog_title
       FROM reward_campaigns c
       JOIN reward_rules r ON r.id = c.rule_id
       JOIN reward_catalog cat ON cat.id = c.catalog_id
       ORDER BY c.created_at DESC`,
    )
    .all();
  const rawGrants = db
    .prepare(
      `SELECT g.*, u.synthetic_handle, u.email, c.code as campaign_code
       FROM reward_grants g
       JOIN users u ON u.id = g.user_id
       JOIN reward_campaigns c ON c.id = g.campaign_id
       ORDER BY g.created_at DESC LIMIT 100`,
    )
    .all() as Array<Record<string, unknown> & { email?: string }>;
  const grants = rawGrants.map((row) => ({
    ...row,
    email: maskEmailServer(String(row.email ?? "")),
    email_masked: true as const,
  }));
  return { catalog, rules, campaigns, grants };
}

export function getPlayerRewards(userId: string) {
  const db = getDb();
  const wallet = db.prepare("SELECT * FROM reward_wallets WHERE user_id = ?").get(userId);
  const grants = db
    .prepare(
      `SELECT g.*, c.code as campaign_code, c.title as campaign_title
       FROM reward_grants g
       JOIN reward_campaigns c ON c.id = g.campaign_id
       WHERE g.user_id = ? ORDER BY g.created_at DESC`,
    )
    .all(userId);
  const catalog = db.prepare("SELECT * FROM reward_catalog WHERE active = 1 ORDER BY points_cost ASC").all();
  return { wallet, grants, catalog };
}

export function createCatalogItem(
  actor: AuthenticatedActor,
  input: { code: string; title: string; description: string; category: "BADGE" | "COSMETIC" | "LAB_PERK"; pointsCost: number },
  ipHash: string,
) {
  const db = getDb();
  const title = assertSafeText(input.title, "title");
  const description = assertSafeText(input.description, "description");
  const ethical = validateEthicalRewardRule(`${title} ${description}`);
  if (!ethical.ok) throw new ServiceError(400, "ETHICAL_GUARDRAIL_VIOLATION", ethical.reason!);

  const id = `cat_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO reward_catalog (id, code, title, description, category, points_cost, monetary_value, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)`,
    ).run(id, input.code.toUpperCase(), title, description, input.category, input.pointsCost, now);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "REWARD_CATALOG_CREATED",
      resourceType: "reward_catalog",
      resourceId: id,
      outcome: "SUCCESS",
      ipHash,
      after: { code: input.code.toUpperCase(), monetaryValue: 0 },
    });
  });
  return db.prepare("SELECT * FROM reward_catalog WHERE id = ?").get(id);
}

export function createVersionedRule(
  actor: AuthenticatedActor,
  input: {
    ruleCode: string;
    title: string;
    pointsAmount: number;
    maxGrantsPerUser: number;
    maxTotalGrants: number;
    expirationDays: number;
    eligibility: {
      requireKycVerified: boolean;
      minAccountAgeDays: number;
      excludeSelfExcluded: boolean;
      maxRiskTier: "LOW" | "MEDIUM";
    };
  },
  ipHash: string,
) {
  const db = getDb();
  const title = assertSafeText(input.title, "title");
  const ethical = validateEthicalRewardRule(`${input.ruleCode} ${title} ${JSON.stringify(input.eligibility)}`);
  if (!ethical.ok) {
    throw new ServiceError(400, "ETHICAL_GUARDRAIL_VIOLATION", ethical.reason!);
  }

  const ruleCode = input.ruleCode.trim().toUpperCase();
  const latest = db
    .prepare("SELECT MAX(version) as max_ver FROM reward_rules WHERE rule_code = ?")
    .get(ruleCode) as { max_ver: number | null } | undefined;
  const nextVersion = (latest?.max_ver ?? 0) + 1;
  const id = `rul_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO reward_rules (
        id, rule_code, version, title, points_amount, max_grants_per_user, max_total_grants,
        expiration_days, eligibility_json, active, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      id,
      ruleCode,
      nextVersion,
      title,
      input.pointsAmount,
      input.maxGrantsPerUser,
      input.maxTotalGrants,
      input.expirationDays,
      JSON.stringify({ ...input.eligibility, excludeSelfExcluded: true }),
      actor.id,
      now,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "REWARD_RULE_VERSION_CREATED",
      resourceType: "reward_rule",
      resourceId: id,
      outcome: "SUCCESS",
      ipHash,
      after: { ruleCode, version: nextVersion, pointsAmount: input.pointsAmount },
    });
  });

  return db.prepare("SELECT * FROM reward_rules WHERE id = ?").get(id);
}

export function createCampaign(
  actor: AuthenticatedActor,
  input: { code: string; title: string; description: string; ruleId: string; catalogId: string },
  ipHash: string,
) {
  const db = getDb();
  const title = assertSafeText(input.title, "title");
  const description = assertSafeText(input.description, "description");
  const ethical = validateEthicalRewardRule(`${title} ${description}`);
  if (!ethical.ok) throw new ServiceError(400, "ETHICAL_GUARDRAIL_VIOLATION", ethical.reason!);

  const id = `cmp_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  // Campanhas sempre nascem INACTIVE por padrão!
  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO reward_campaigns (id, code, title, description, rule_id, catalog_id, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'INACTIVE', ?, ?, ?)`,
    ).run(id, input.code.trim().toUpperCase(), title, description, input.ruleId, input.catalogId, actor.id, now, now);

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "REWARD_CAMPAIGN_CREATED_INACTIVE",
      resourceType: "reward_campaign",
      resourceId: id,
      outcome: "SUCCESS",
      ipHash,
      after: { status: "INACTIVE" },
    });
  });

  return db.prepare("SELECT * FROM reward_campaigns WHERE id = ?").get(id);
}

export function requestCampaignActivation(
  actor: AuthenticatedActor,
  campaignId: string,
  justification: string,
  ipHash: string,
) {
  const db = getDb();
  return runInTransaction(db, () => {
    const camp = db.prepare("SELECT id, status FROM reward_campaigns WHERE id = ?").get(campaignId) as
      | { id: string; status: string }
      | undefined;
    if (!camp) throw new ServiceError(404, "CAMPAIGN_NOT_FOUND", "Campanha não encontrada.");
    if (camp.status !== "INACTIVE" && camp.status !== "PAUSED") {
      throw new ServiceError(
        409,
        "CAMPAIGN_INVALID_STATE",
        `Campanha no estado ${camp.status} não pode solicitar ativação.`,
      );
    }

    db.prepare("UPDATE reward_campaigns SET status = 'PENDING_APPROVAL', updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      campaignId,
    );
    return insertApprovalRequestTx(
      db,
      actor,
      {
        actionType: "REWARD_CAMPAIGN_ACTIVATE",
        targetResourceType: "reward_campaign",
        targetResourceId: campaignId,
        payload: { campaignId, targetStatus: "ACTIVE" },
        justification,
      },
      ipHash,
    );
  });
}

export function requestRewardGrant(
  actor: AuthenticatedActor,
  input: { userId: string; campaignId: string; grantPeriodKey: string; idempotencyKey: string; justification: string },
  ipHash: string,
) {
  const db = getDb();
  const justification = assertSafeText(input.justification, "justification");
  if (justification.length < 10) {
    throw new ServiceError(400, "JUSTIFICATION_TOO_SHORT", "Justificativa deve ter pelo menos 10 caracteres.");
  }

  return runInTransaction(db, () => {
    const camp = db
      .prepare(
        `SELECT c.id, c.status, r.id as rule_id, r.version as rule_version, r.points_amount,
                r.max_grants_per_user, r.max_total_grants, r.expiration_days, r.eligibility_json
         FROM reward_campaigns c
         JOIN reward_rules r ON r.id = c.rule_id
         WHERE c.id = ?`,
      )
      .get(input.campaignId) as
      | {
          id: string;
          status: string;
          rule_id: string;
          rule_version: number;
          points_amount: number;
          max_grants_per_user: number;
          max_total_grants: number;
          expiration_days: number;
          eligibility_json: string;
        }
      | undefined;

    if (!camp) throw new ServiceError(404, "CAMPAIGN_NOT_FOUND", "Campanha não encontrada.");
    if (camp.status !== "ACTIVE") {
      throw new ServiceError(409, "CAMPAIGN_NOT_ACTIVE", "Campanha precisa estar ACTIVE (aprovada) para conceder pontos.");
    }

    // Idempotência explícita dentro da transação
    const existingByKey = db
      .prepare("SELECT id FROM reward_grants WHERE idempotency_key = ?")
      .get(input.idempotencyKey) as { id: string } | undefined;
    if (existingByKey) {
      throw new ServiceError(409, "DUPLICATE_REWARD_GRANT", "Concessão duplicada bloqueada pela chave de idempotência.");
    }

    const target = db
      .prepare(
        `SELECT u.id, u.status, u.created_at, v.kyc_status, v.eligibility_status, v.risk_tier
         FROM users u
         JOIN user_verifications v ON v.user_id = u.id
         WHERE u.id = ?`,
      )
      .get(input.userId) as
      | {
          id: string;
          status: string;
          created_at: string;
          kyc_status: string;
          eligibility_status: string;
          risk_tier: string;
        }
      | undefined;
    if (!target) throw new ServiceError(404, "USER_NOT_FOUND", "Usuário alvo não encontrado.");

    // Elegibilidade estrita (anti-vulnerabilidade / autoexclusão)
    if (target.status !== "ACTIVE" || target.eligibility_status === "SELF_EXCLUDED" || target.eligibility_status === "SUSPENDED") {
      throw new ServiceError(403, "PLAYER_INELIGIBLE", "Conta restrita, suspensa ou autoexcluída não é elegível a recompensas.");
    }
    if (target.risk_tier === "HIGH" || target.risk_tier === "CRITICAL") {
      throw new ServiceError(403, "PLAYER_RISK_INELIGIBLE", "Contas com risco elevado não podem receber campanhas promocionais.");
    }
    const elig = JSON.parse(camp.eligibility_json) as { requireKycVerified?: boolean; maxRiskTier?: string };
    if (elig.requireKycVerified && target.kyc_status !== "VERIFIED_SIMULATED") {
      throw new ServiceError(403, "KYC_NOT_VERIFIED", "Campanha exige verificação KYC simulada concluída.");
    }

    // Prevenção de duplicidade por período e limites dentro da mesma transação BEGIN IMMEDIATE
    const dupPeriod = db
      .prepare(
        "SELECT id FROM reward_grants WHERE user_id = ? AND campaign_id = ? AND rule_version = ? AND grant_period_key = ? AND status != 'REVOKED'",
      )
      .get(input.userId, input.campaignId, camp.rule_version, input.grantPeriodKey) as { id: string } | undefined;
    if (dupPeriod) {
      throw new ServiceError(409, "DUPLICATE_REWARD_GRANT", "Usuário já possui concessão nesta campanha/versão/período.");
    }

    const userCount = db
      .prepare(
        "SELECT COUNT(*) as c FROM reward_grants WHERE user_id = ? AND campaign_id = ? AND status IN ('PENDING_APPROVAL','GRANTED')",
      )
      .get(input.userId, input.campaignId) as { c: number };
    if (userCount.c >= camp.max_grants_per_user) {
      throw new ServiceError(409, "USER_GRANT_LIMIT_REACHED", "Limite de concessões por usuário atingido.");
    }

    const totalCount = db
      .prepare(
        "SELECT COUNT(*) as c FROM reward_grants WHERE campaign_id = ? AND status IN ('PENDING_APPROVAL','GRANTED')",
      )
      .get(input.campaignId) as { c: number };
    if (totalCount.c >= camp.max_total_grants) {
      throw new ServiceError(409, "CAMPAIGN_GRANT_LIMIT_REACHED", "Teto global de concessões da campanha atingido.");
    }

    const grantId = `grt_${crypto.randomUUID()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + camp.expiration_days * 24 * 3600 * 1000).toISOString();

    db.prepare(
      `INSERT INTO reward_grants (
        id, user_id, campaign_id, rule_id, rule_version, grant_period_key, idempotency_key,
        points_amount, status, expires_at, maker_id, justification, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?, ?)`,
    ).run(
      grantId,
      input.userId,
      input.campaignId,
      camp.rule_id,
      camp.rule_version,
      input.grantPeriodKey,
      input.idempotencyKey,
      camp.points_amount,
      expiresAt,
      actor.id,
      justification,
      now.toISOString(),
    );

    const approval = insertApprovalRequestTx(
      db,
      actor,
      {
        actionType: "REWARD_GRANT",
        targetResourceType: "reward_grant",
        targetResourceId: grantId,
        payload: { grantId, userId: input.userId, pointsAmount: camp.points_amount },
        justification,
      },
      ipHash,
    );

    return { grantId, approval };
  });
}

export function requestRewardRevocation(
  actor: AuthenticatedActor,
  grantId: string,
  reason: string,
  ipHash: string,
) {
  const db = getDb();
  const grant = db.prepare("SELECT id, status FROM reward_grants WHERE id = ?").get(grantId) as
    | { id: string; status: string }
    | undefined;
  if (!grant) throw new ServiceError(404, "GRANT_NOT_FOUND", "Concessão não encontrada.");
  if (grant.status !== "GRANTED") {
    throw new ServiceError(409, "INVALID_GRANT_STATE", "Apenas concessões efetivadas (GRANTED) podem ser revogadas.");
  }
  return createApprovalRequest(
    actor,
    {
      actionType: "REWARD_REVOKE",
      targetResourceType: "reward_grant",
      targetResourceId: grantId,
      payload: { grantId, reason },
      justification: reason,
    },
    ipHash,
  );
}

export function expireOverdueGrants(actor: AuthenticatedActor, ipHash: string): { expiredCount: number } {
  const db = getDb();
  const now = new Date().toISOString();
  return runInTransaction(db, () => {
    const overdue = db
      .prepare("SELECT id, user_id, points_amount FROM reward_grants WHERE status = 'GRANTED' AND expires_at <= ?")
      .all(now) as Array<{ id: string; user_id: string; points_amount: number }>;

    for (const g of overdue) {
      db.prepare("UPDATE reward_grants SET status = 'EXPIRED' WHERE id = ?").run(g.id);
      db.prepare(
        `UPDATE reward_wallets
         SET points_balance = MAX(0, points_balance - ?), lifetime_expired = lifetime_expired + ?, updated_at = ?
         WHERE user_id = ?`,
      ).run(g.points_amount, g.points_amount, now, g.user_id);
    }

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "REWARD_EXPIRATION_SWEEP",
      resourceType: "reward_grants",
      outcome: "SUCCESS",
      ipHash,
      after: { expiredCount: overdue.length },
    });
    return { expiredCount: overdue.length };
  });
}
