import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { registerSeedHandler, runInTransaction } from "@/db/connection";
import { hashPassword } from "@/lib/security/argon2";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { deriveLabAdminTotpSecret } from "@/lib/security/lab-totp-seed";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/security/rbac";
import type { Role, UserStatus } from "@/lib/types";

export const LAB_DEFAULT_PASSWORD =
  process.env.IGC_LAB_DEFAULT_PASSWORD || (process.env.NODE_ENV === "production" ? "" : "LabZero#2026!");

interface SyntheticUserSeed {
  id: string;
  email: string;
  handle: string;
  name: string;
  role: Role;
  status: UserStatus;
  birthYear: number;
  region: string;
  kycStatus: "PENDING_SIMULATED" | "VERIFIED_SIMULATED" | "MANUAL_REVIEW" | "REJECTED_SIMULATED";
  ageStatus: "PENDING" | "VERIFIED_18_PLUS" | "UNDERAGE_BLOCKED";
  eligibilityStatus: "ELIGIBLE" | "RESTRICTED_REGION" | "SELF_EXCLUDED" | "SUSPENDED";
  riskScore: number;
  riskTier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  credits: number;
  rewardPoints: number;
}

const SYNTHETIC_USERS: SyntheticUserSeed[] = [
  {
    id: "usr_player_alpha",
    email: "player.alpha@lab.igaming.test",
    handle: "syn_player_alpha",
    name: "Jogador Sintético Alpha",
    role: "PLAYER",
    status: "ACTIVE",
    birthYear: 1994,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 14,
    riskTier: "LOW",
    credits: 1500,
    rewardPoints: 250,
  },
  {
    id: "usr_player_beta",
    email: "player.beta@lab.igaming.test",
    handle: "syn_player_beta",
    name: "Jogador Sintético Beta",
    role: "PLAYER",
    status: "ACTIVE",
    birthYear: 1997,
    region: "BR-LAB",
    kycStatus: "PENDING_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 36,
    riskTier: "MEDIUM",
    credits: 900,
    rewardPoints: 0,
  },
  {
    id: "usr_player_excluded",
    email: "player.excluded@lab.igaming.test",
    handle: "syn_player_excluded",
    name: "Jogador Autoexcluído Gamma",
    role: "PLAYER",
    status: "SELF_EXCLUDED",
    birthYear: 1991,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "SELF_EXCLUDED",
    riskScore: 78,
    riskTier: "HIGH",
    credits: 400,
    rewardPoints: 0,
  },
  {
    id: "usr_support_01",
    email: "support@lab.igaming.test",
    handle: "op_support_01",
    name: "Operador Support Lab",
    role: "SUPPORT",
    status: "ACTIVE",
    birthYear: 1990,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 5,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_finance_01",
    email: "finance@lab.igaming.test",
    handle: "op_finance_01",
    name: "Analista Financeiro Lab",
    role: "FINANCIAL_ANALYST",
    status: "ACTIVE",
    birthYear: 1989,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 5,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_security_01",
    email: "security@lab.igaming.test",
    handle: "op_security_01",
    name: "Analista Segurança Lab",
    role: "SECURITY_ANALYST",
    status: "ACTIVE",
    birthYear: 1988,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 4,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_compliance_01",
    email: "compliance@lab.igaming.test",
    handle: "op_compliance_01",
    name: "Oficial Compliance Lab",
    role: "COMPLIANCE",
    status: "ACTIVE",
    birthYear: 1987,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 4,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_admin_01",
    email: "admin.one@lab.igaming.test",
    handle: "op_admin_01",
    name: "Administrador Maker Lab",
    role: "ADMIN",
    status: "ACTIVE",
    birthYear: 1986,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 3,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_admin_02",
    email: "admin.two@lab.igaming.test",
    handle: "op_admin_02",
    name: "Administrador Checker Lab",
    role: "ADMIN",
    status: "ACTIVE",
    birthYear: 1985,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 3,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
  {
    id: "usr_superadmin_01",
    email: "superadmin@lab.igaming.test",
    handle: "op_superadmin_01",
    name: "Super Admin Governança",
    role: "SUPER_ADMIN",
    status: "ACTIVE",
    birthYear: 1984,
    region: "BR-LAB",
    kycStatus: "VERIFIED_SIMULATED",
    ageStatus: "VERIFIED_18_PLUS",
    eligibilityStatus: "ELIGIBLE",
    riskScore: 2,
    riskTier: "LOW",
    credits: 0,
    rewardPoints: 0,
  },
];

export function seedDatabase(db: DatabaseSync): void {
  if (process.env.NODE_ENV === "production" && process.env.IGC_ALLOW_SYNTHETIC_SEED !== "true") {
    throw new Error("SYNTHETIC_SEED_FORBIDDEN_IN_PRODUCTION");
  }
  if (!LAB_DEFAULT_PASSWORD) {
    throw new Error("IGC_LAB_DEFAULT_PASSWORD_REQUIRED");
  }
  const existing = db.prepare("SELECT COUNT(*) as total FROM users").get() as { total: number } | undefined;
  if (existing && existing.total > 0) return;

  const now = new Date().toISOString();
  const baseMs = Date.now();

  runInTransaction(db, () => {
    // 1. Permissões RBAC padrão
    const insertPerm = db.prepare(
      "INSERT OR IGNORE INTO role_permissions (role, permission, granted_by, updated_at) VALUES (?, ?, 'SYSTEM_SEED', ?)",
    );
    for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      for (const perm of perms) {
        insertPerm.run(role, perm, now);
      }
    }

    // 2. Configurações experimentais do ambiente
    const settings: Array<[string, string, string]> = [
      ["session_idle_minutes", "30", "Timeout ocioso de sessão em minutos"],
      ["session_max_hours", "12", "Duração máxima absoluta de sessão em horas"],
      ["brute_force_max_attempts", "5", "Tentativas falhas antes de bloqueio temporário"],
      ["brute_force_lockout_minutes", "15", "Duração do bloqueio de força bruta em minutos"],
      ["admin_require_mfa", "true", "Exigir MFA ativo para operadores administrativos"],
      ["lab_banner_enabled", "true", "Exibir faixa permanente de ambiente experimental sintético"],
    ];
    const insertSetting = db.prepare(
      "INSERT OR IGNORE INTO env_settings (key, value, description, updated_by, updated_at) VALUES (?, ?, ?, 'SYSTEM_SEED', ?)",
    );
    for (const [k, v, d] of settings) {
      insertSetting.run(k, v, d, now);
    }

    // 3. Usuários sintéticos, privacidade, limites, verificações e carteiras
    for (let i = 0; i < SYNTHETIC_USERS.length; i++) {
      const u = SYNTHETIC_USERS[i];
      const pwHash = hashPassword(LAB_DEFAULT_PASSWORD);
      const selfExcludedUntil =
        u.status === "SELF_EXCLUDED" ? new Date(baseMs + 90 * 24 * 3600 * 1000).toISOString() : null;

      const isOperator = u.role !== "PLAYER";
      const mfaSecret = isOperator ? deriveLabAdminTotpSecret(u.id) : null;
      db.prepare(
        `INSERT INTO users (
          id, email, synthetic_handle, display_name, password_hash, role, status,
          declared_birth_year, region_code, locale, timezone, mfa_enabled, mfa_secret_enc,
          self_excluded_until, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pt-BR', 'America/Sao_Paulo', ?, ?, ?, ?, ?)`,
      ).run(
        u.id,
        u.email,
        u.handle,
        u.name,
        pwHash,
        u.role,
        u.status,
        u.birthYear,
        u.region,
        isOperator ? 1 : 0,
        mfaSecret,
        selfExcludedUntil,
        now,
        now,
      );

      db.prepare(
        `INSERT INTO user_privacy_settings (
          user_id, marketing_opt_in, analytics_opt_in, personalized_offers_opt_in, session_anomaly_alerts, updated_at
        ) VALUES (?, 0, 1, 0, 1, ?)`,
      ).run(u.id, now);

      db.prepare(
        `INSERT INTO user_limits (
          user_id, daily_credit_limit, weekly_credit_limit, monthly_credit_limit,
          session_minutes_limit, reality_check_minutes, updated_at
        ) VALUES (?, 1000, 5000, 15000, 120, 30, ?)`,
      ).run(u.id, now);

      db.prepare(
        `INSERT INTO user_verifications (
          user_id, kyc_status, kyc_synthetic_ref, age_status, eligibility_status,
          risk_score, risk_tier, risk_factors_json, reviewed_by, reviewed_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SYSTEM_SEED', ?, ?)`,
      ).run(
        u.id,
        u.kycStatus,
        `SYN-ID-${String(1000 + i)}`,
        u.ageStatus,
        u.eligibilityStatus,
        u.riskScore,
        u.riskTier,
        JSON.stringify(u.status === "SELF_EXCLUDED" ? ["SELF_EXCLUSION_ACTIVE"] : ["SYNTHETIC_LAB_PROFILE"]),
        now,
        now,
      );

      const walletId = `wal_${u.id}`;
      db.prepare(
        `INSERT INTO virtual_wallets (id, user_id, currency, available_credits, locked_credits, updated_at)
         VALUES (?, ?, 'VCR', ?, 0, ?)`,
      ).run(walletId, u.id, u.credits, now);

      db.prepare(
        `INSERT INTO reward_wallets (user_id, points_balance, lifetime_granted, lifetime_revoked, lifetime_expired, updated_at)
         VALUES (?, ?, ?, 0, 0, ?)`,
      ).run(u.id, u.rewardPoints, u.rewardPoints, now);
    }

    // 4. Lançamentos confirmados balanceados no ledger + rodadas imutáveis para alpha/beta/excluded
    const ledgerSeeds: Array<{
      id: string;
      walletId: string;
      userId: string;
      type: string;
      amount: number;
      after: number;
      ref: string;
      offsetMin: number;
    }> = [
      { id: "led_001", walletId: "wal_usr_player_alpha", userId: "usr_player_alpha", type: "CREDIT_GRANT_LAB", amount: 1200, after: 1200, ref: "LAB-GRANT-01", offsetMin: 180 },
      { id: "led_002", walletId: "wal_usr_player_alpha", userId: "usr_player_alpha", type: "WAGER_DEBIT", amount: -200, after: 1000, ref: "RND-001", offsetMin: 120 },
      { id: "led_003", walletId: "wal_usr_player_alpha", userId: "usr_player_alpha", type: "PAYOUT_CREDIT", amount: 500, after: 1500, ref: "RND-001", offsetMin: 119 },
      { id: "led_004", walletId: "wal_usr_player_beta", userId: "usr_player_beta", type: "CREDIT_GRANT_LAB", amount: 1000, after: 1000, ref: "LAB-GRANT-02", offsetMin: 90 },
      { id: "led_005", walletId: "wal_usr_player_beta", userId: "usr_player_beta", type: "WAGER_DEBIT", amount: -100, after: 900, ref: "RND-002", offsetMin: 60 },
      { id: "led_006", walletId: "wal_usr_player_excluded", userId: "usr_player_excluded", type: "CREDIT_GRANT_LAB", amount: 400, after: 400, ref: "LAB-GRANT-03", offsetMin: 240 },
    ];
    for (const l of ledgerSeeds) {
      const ts = new Date(baseMs - l.offsetMin * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO ledger_entries (id, wallet_id, user_id, entry_type, amount_credits, balance_after, status, reference_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?)`,
      ).run(l.id, l.walletId, l.userId, l.type, l.amount, l.after, l.ref, ts);
    }

    const roundsSeeds: Array<[string, string, string, string, number, number, "WIN" | "LOSS" | "DRAW", number]> = [
      ["rnd_001", "usr_player_alpha", "CRASH_LAB", "Crash Experimental", 200, 500, "WIN", 119],
      ["rnd_002", "usr_player_beta", "DICE_LAB", "Dado Criptográfico", 100, 0, "LOSS", 60],
      ["rnd_003", "usr_player_alpha", "ROULETTE_SIM", "Roleta Simulada Zero", 150, 150, "DRAW", 45],
    ];
    for (const [id, userId, code, name, wager, payout, outcome, minAgo] of roundsSeeds) {
      const ts = new Date(baseMs - minAgo * 60 * 1000).toISOString();
      const pfHash = crypto.createHash("sha256").update(`${id}:${code}:${wager}:${payout}`).digest("hex");
      db.prepare(
        `INSERT INTO game_rounds (id, user_id, game_code, game_name, wager_credits, payout_credits, outcome, provably_fair_hash, status, settled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SETTLED', ?)`,
      ).run(id, userId, code, name, wager, payout, outcome, pfHash, ts);
    }

    // 5. Relatório inicial de reconciliação (100% balanceado: 1500+900+400 = 2800)
    db.prepare(
      `INSERT INTO reconciliation_reports (
        id, report_date, total_wallets, sum_wallet_balances, sum_ledger_net,
        total_rounds_wager, total_rounds_payout, discrepancy_credits, status, generated_at
      ) VALUES ('rec_seed_001', ?, 10, 2800, 2800, 450, 650, 0, 'BALANCED', ?)`,
    ).run(now.slice(0, 10), now);

    // 6. Rewards Engine: catálogo (monetary_value=0), regras versionadas e campanhas INACTIVE por padrão
    db.prepare(
      `INSERT INTO reward_catalog (id, code, title, description, category, points_cost, monetary_value, active, created_at)
       VALUES
       ('cat_badge_explorer', 'BADGE_EXPLORER', 'Insígnia Explorador Lab', 'Distintivo cosmético de testes sem valor financeiro.', 'BADGE', 100, 0, 1, ?),
       ('cat_cosmetic_dark', 'COSMETIC_OBSIDIAN', 'Moldura Obsidian', 'Moldura de perfil experimental não conversível.', 'COSMETIC', 250, 0, 1, ?),
       ('cat_perk_sandbox', 'LAB_SANDBOX_PASS', 'Passe Sandbox Simulado', 'Acesso a modo de simulação estendida de rodadas fictícias.', 'LAB_PERK', 400, 0, 1, ?)`,
    ).run(now, now, now);

    db.prepare(
      `INSERT INTO reward_rules (
        id, rule_code, version, title, points_amount, max_grants_per_user, max_total_grants,
        expiration_days, eligibility_json, active, created_by, created_at
      ) VALUES
      ('rul_onboarding_v1', 'ONBOARDING_VERIFY', 1, 'Verificação Simulada Concluída v1', 150, 1, 500, 30, ?, 1, 'usr_admin_01', ?),
      ('rul_fairplay_v1', 'RESPONSIBLE_CHECKIN', 1, 'Check-in de Jogo Responsável v1', 100, 2, 200, 14, ?, 1, 'usr_compliance_01', ?)`,
    ).run(
      JSON.stringify({ requireKycVerified: true, minAccountAgeDays: 0, excludeSelfExcluded: true, maxRiskTier: "MEDIUM" }),
      now,
      JSON.stringify({ requireKycVerified: false, minAccountAgeDays: 0, excludeSelfExcluded: true, maxRiskTier: "LOW" }),
      now,
    );

    // Campanhas obrigatoriamente INACTIVE por padrão!
    db.prepare(
      `INSERT INTO reward_campaigns (id, code, title, description, rule_id, catalog_id, status, created_by, created_at, updated_at)
       VALUES
       ('cmp_onboarding_2026', 'CAMP_ONBOARDING_LAB', 'Campanha Onboarding Simulado', 'Concede pontos não conversíveis após verificação sintética. Desativada por padrão.', 'rul_onboarding_v1', 'cat_badge_explorer', 'INACTIVE', 'usr_admin_01', ?, ?),
       ('cmp_responsible_2026', 'CAMP_RESPONSIBLE_PLAY', 'Campanha Uso Responsável', 'Reconhece configuração de limites e revisão de privacidade. Desativada por padrão.', 'rul_fairplay_v1', 'cat_cosmetic_dark', 'INACTIVE', 'usr_compliance_01', ?, ?)`,
    ).run(now, now, now, now);

    db.prepare(
      `INSERT INTO reward_grants (
        id, user_id, campaign_id, rule_id, rule_version, grant_period_key, idempotency_key,
        points_amount, status, expires_at, maker_id, checker_id, justification, created_at
      ) VALUES (
        'grt_seed_001', 'usr_player_alpha', 'cmp_onboarding_2026', 'rul_onboarding_v1', 1, '2026-12',
        'seed-grant-alpha-001', 250, 'GRANTED', ?, 'usr_admin_01', 'usr_admin_02',
        'Concessão inicial sintética para demonstração de histórico auditável.', ?
      )`,
    ).run(new Date(baseMs + 30 * 24 * 3600 * 1000).toISOString(), now);

    // 7. Solicitação Maker-Checker pendente de demonstração
    db.prepare(
      `INSERT INTO approval_requests (
        id, action_type, target_resource_type, target_resource_id, payload_json,
        justification, maker_id, maker_role, status, created_at
      ) VALUES (
        'apr_seed_001', 'REWARD_CAMPAIGN_ACTIVATE', 'reward_campaign', 'cmp_onboarding_2026',
        ?, 'Ativação inicial controlada da campanha de onboarding experimental para QA.',
        'usr_admin_01', 'ADMIN', 'PENDING', ?
      )`,
    ).run(JSON.stringify({ campaignId: "cmp_onboarding_2026", targetStatus: "ACTIVE" }), now);

    // 8. Alerta inicial e evento raiz da hash chain de auditoria
    emitSecurityAlert(db, {
      severity: "MEDIUM",
      alertType: "SELF_EXCLUSION_MONITOR",
      userId: "usr_player_excluded",
      actorId: "SYSTEM_SEED",
      summary: "Conta sintética usr_player_excluded em período ativo de autoexclusão (90 dias).",
      details: { reason: "SELF_EXCLUSION_LAB_SAMPLE" },
    });

    logAuditEvent(db, {
      actorId: "SYSTEM_SEED",
      actorRole: "SUPER_ADMIN",
      action: "LAB_ENVIRONMENT_INITIALIZED",
      resourceType: "system",
      resourceId: "igaming-core-pam",
      outcome: "SUCCESS",
      justification: "Inicialização determinística do ambiente experimental com dados sintéticos.",
      after: { usersCount: SYNTHETIC_USERS.length, campaignsDefaultStatus: "INACTIVE" },
    });
  });
}

registerSeedHandler(seedDatabase);
