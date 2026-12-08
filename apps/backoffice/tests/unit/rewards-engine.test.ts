import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { approveRequest } from "@/lib/services/maker-checker-service";
import {
  createCampaign,
  createVersionedRule,
  expireOverdueGrants,
  requestCampaignActivation,
  requestRewardGrant,
  requestRewardRevocation,
} from "@/lib/services/rewards-service";
import type { AuthenticatedActor } from "@/lib/types";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const ADMIN_MAKER: AuthenticatedActor = {
  id: "usr_admin_01",
  email: "admin.one@lab.igaming.test",
  syntheticHandle: "op_admin_01",
  displayName: "Admin 1",
  role: "ADMIN",
  status: "ACTIVE",
  requiresBirthYear: false,
  mfaEnabled: false,
  sessionId: "ses_maker",
  familyId: "fam_maker",
  mfaVerified: false,
  csrfToken: "csrf1",
  permissions: ["admin:rewards:write", "admin:rewards:grant", "admin:rewards:revoke", "admin:approvals:decide"],
};

const ADMIN_CHECKER: AuthenticatedActor = {
  ...ADMIN_MAKER,
  id: "usr_admin_02",
  email: "admin.two@lab.igaming.test",
  syntheticHandle: "op_admin_02",
  displayName: "Admin 2",
  sessionId: "ses_checker",
};

describe("Rewards Engine Experimental", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-unit-rewards-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("cria campanhas INACTIVE por padrão, versiona regras e bloqueia regras antiéticas", () => {
    expect(() =>
      createVersionedRule(
        ADMIN_MAKER,
        {
          ruleCode: "LOSS_RECOVERY_BAD",
          title: "Recuperação de perdas para jogadores",
          pointsAmount: 100,
          maxGrantsPerUser: 1,
          maxTotalGrants: 10,
          expirationDays: 30,
          eligibility: { requireKycVerified: false, minAccountAgeDays: 0, excludeSelfExcluded: true, maxRiskTier: "LOW" },
        },
        "ip1",
      ),
    ).toThrow(/ETHICAL_GUARDRAIL_VIOLATION/);

    const r1 = createVersionedRule(
      ADMIN_MAKER,
      {
        ruleCode: "CHECKIN_LAB",
        title: "Check-in Educativo v1",
        pointsAmount: 100,
        maxGrantsPerUser: 1,
        maxTotalGrants: 10,
        expirationDays: 30,
        eligibility: { requireKycVerified: true, minAccountAgeDays: 0, excludeSelfExcluded: true, maxRiskTier: "LOW" },
      },
      "ip1",
    ) as { id: string; version: number };

    const r2 = createVersionedRule(
      ADMIN_MAKER,
      {
        ruleCode: "CHECKIN_LAB",
        title: "Check-in Educativo v2",
        pointsAmount: 120,
        maxGrantsPerUser: 1,
        maxTotalGrants: 10,
        expirationDays: 30,
        eligibility: { requireKycVerified: true, minAccountAgeDays: 0, excludeSelfExcluded: true, maxRiskTier: "LOW" },
      },
      "ip1",
    ) as { id: string; version: number };

    expect(r1.version).toBe(1);
    expect(r2.version).toBe(2);

    const camp = createCampaign(
      ADMIN_MAKER,
      {
        code: "CAMP_EDU_TEST",
        title: "Campanha Educativa",
        description: "Reconhecimento não monetário de verificação.",
        ruleId: r2.id,
        catalogId: "cat_badge_explorer",
      },
      "ip1",
    ) as { id: string; status: string };

    expect(camp.status).toBe("INACTIVE");
  });

  it("impede duplicidade, bloqueia autoexcluídos, mantém ledger separado e suporta revogação/expiração", () => {
    const db = getDb();
    // Ativa cmp_onboarding_2026 via aprovação do Checker
    approveRequest(ADMIN_CHECKER, "apr_seed_001", "Aprovado para teste", "ip2");

    // Usuário autoexcluído não pode receber concessão
    expect(() =>
      requestRewardGrant(
        ADMIN_MAKER,
        {
          userId: "usr_player_excluded",
          campaignId: "cmp_onboarding_2026",
          grantPeriodKey: "2026-12",
          idempotencyKey: "idem-excl-1",
          justification: "Tentativa de concessão em conta autoexcluída.",
        },
        "ip1",
      ),
    ).toThrow(/restrita, suspensa ou autoexcluída/);

    // Limite de 1 por usuário em cmp_onboarding_2026 (já possui grt_seed_001) deve bloquear nova concessão
    expect(() =>
      requestRewardGrant(
        ADMIN_MAKER,
        {
          userId: "usr_player_alpha",
          campaignId: "cmp_onboarding_2026",
          grantPeriodKey: "2027-01",
          idempotencyKey: "idem-limit-1",
          justification: "Testando limite por usuário na campanha de onboarding.",
        },
        "ip1",
      ),
    ).toThrow(/Limite de concessões/);

    // Ativa cmp_responsible_2026 (max_grants_per_user = 2, 100 PTS) para testar concessão + idempotência + revogação
    const actResp = requestCampaignActivation(ADMIN_MAKER, "cmp_responsible_2026", "Ativando campanha de check-in.", "ip1") as {
      id: string;
    };
    approveRequest(ADMIN_CHECKER, actResp.id, "Campanha responsável aprovada", "ip2");

    // Concessão válida para player alpha em novo período + aprovação
    const granted = requestRewardGrant(
      ADMIN_MAKER,
      {
        userId: "usr_player_alpha",
        campaignId: "cmp_responsible_2026",
        grantPeriodKey: "2027-01",
        idempotencyKey: "idem-alpha-202701",
        justification: "Concessão experimental periódica autorizada.",
      },
      "ip1",
    ) as { grantId: string; approval: { id: string } };

    // Duplicidade pela mesma chave de idempotência falha
    expect(() =>
      requestRewardGrant(
        ADMIN_MAKER,
        {
          userId: "usr_player_alpha",
          campaignId: "cmp_responsible_2026",
          grantPeriodKey: "2027-02",
          idempotencyKey: "idem-alpha-202701",
          justification: "Tentativa duplicada por idempotência.",
        },
        "ip1",
      ),
    ).toThrow(/duplicada/);

    // Verifica separação total: virtual_wallets.available_credits permanece 1500 VCR antes e depois!
    const vcrBefore = (
      db.prepare("SELECT available_credits FROM virtual_wallets WHERE user_id = 'usr_player_alpha'").get() as {
        available_credits: number;
      }
    ).available_credits;
    approveRequest(ADMIN_CHECKER, granted.approval.id, "Checker aprova pontos", "ip2");
    const vcrAfter = (
      db.prepare("SELECT available_credits FROM virtual_wallets WHERE user_id = 'usr_player_alpha'").get() as {
        available_credits: number;
      }
    ).available_credits;
    const ptsAfter = (
      db.prepare("SELECT points_balance FROM reward_wallets WHERE user_id = 'usr_player_alpha'").get() as {
        points_balance: number;
      }
    ).points_balance;

    expect(vcrBefore).toBe(1500);
    expect(vcrAfter).toBe(1500);
    expect(ptsAfter).toBe(350); // 250 iniciais + 100 da regra rul_fairplay_v1

    // Revogação auditável via Maker-Checker
    const revApr = requestRewardRevocation(
      ADMIN_MAKER,
      granted.grantId,
      "Revogação de auditoria experimental.",
      "ip1",
    ) as { id: string };
    approveRequest(ADMIN_CHECKER, revApr.id, "Revogação confirmada", "ip2");
    const ptsAfterRevoke = (
      db.prepare("SELECT points_balance FROM reward_wallets WHERE user_id = 'usr_player_alpha'").get() as {
        points_balance: number;
      }
    ).points_balance;
    expect(ptsAfterRevoke).toBe(250);

    // Expiração automática de concessões vencidas
    db.prepare("UPDATE reward_grants SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = 'grt_seed_001'").run();
    const sweep = expireOverdueGrants(ADMIN_MAKER, "ip1");
    expect(sweep.expiredCount).toBe(1);
    const ptsFinal = (
      db.prepare("SELECT points_balance FROM reward_wallets WHERE user_id = 'usr_player_alpha'").get() as {
        points_balance: number;
      }
    ).points_balance;
    expect(ptsFinal).toBe(0);
  });

  it("campanha recém-criada exige ativação via Maker-Checker antes de conceder", () => {
    const camp = createCampaign(
      ADMIN_MAKER,
      {
        code: "CAMP_INACTIVE_GUARD",
        title: "Campanha Guardada",
        description: "Testa bloqueio enquanto INACTIVE.",
        ruleId: "rul_fairplay_v1",
        catalogId: "cat_badge_explorer",
      },
      "ip1",
    ) as { id: string };

    expect(() =>
      requestRewardGrant(
        ADMIN_MAKER,
        {
          userId: "usr_player_alpha",
          campaignId: camp.id,
          grantPeriodKey: "2026-12",
          idempotencyKey: "idem-inactive-1",
          justification: "Não deve permitir enquanto INACTIVE.",
        },
        "ip1",
      ),
    ).toThrow(/ACTIVE/);

    const actApr = requestCampaignActivation(ADMIN_MAKER, camp.id, "Ativando campanha após revisão.", "ip1") as {
      id: string;
    };
    approveRequest(ADMIN_CHECKER, actApr.id, "Campanha ativada", "ip2");
    const db = getDb();
    const row = db.prepare("SELECT status FROM reward_campaigns WHERE id = ?").get(camp.id) as { status: string };
    expect(row.status).toBe("ACTIVE");
  });
});
