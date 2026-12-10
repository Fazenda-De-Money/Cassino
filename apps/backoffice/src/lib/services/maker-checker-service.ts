import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb, runInTransaction } from "@/db";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { ROLE_HIERARCHY, canActAsChecker } from "@/lib/security/rbac";
import { assertSafeText } from "@/lib/security/sanitize";
import { ServiceError } from "@/lib/services/auth-service";
import type { ApprovalActionType, AuthenticatedActor, Permission, Role, UserStatus } from "@/lib/types";

export function validateEnvSettingValue(key: string, value: string): void {
  const trimmed = value.trim();
  const intRanges: Record<string, [number, number]> = {
    session_idle_minutes: [5, 120],
    session_max_hours: [1, 24],
    brute_force_max_attempts: [3, 15],
    brute_force_lockout_minutes: [1, 120],
  };
  if (key in intRanges) {
    if (!/^\d+$/.test(trimmed)) {
      throw new ServiceError(400, "INVALID_SETTING_VALUE", `Configuração ${key} requer inteiro positivo.`);
    }
    const num = Number(trimmed);
    const [min, max] = intRanges[key];
    if (num < min || num > max) {
      throw new ServiceError(
        400,
        "SETTING_OUT_OF_RANGE",
        `Configuração ${key} deve estar entre ${min} e ${max}.`,
      );
    }
    return;
  }
  if (key === "admin_require_mfa" || key === "lab_banner_enabled") {
    if (trimmed !== "true" && trimmed !== "false") {
      throw new ServiceError(400, "INVALID_SETTING_VALUE", `Configuração ${key} aceita apenas 'true' ou 'false'.`);
    }
    if (key === "admin_require_mfa" && trimmed === "false" && process.env.IGC_ENFORCE_ADMIN_MFA === "true") {
      throw new ServiceError(
        403,
        "SECURITY_POLICY_IMMUTABLE",
        "IGC_ENFORCE_ADMIN_MFA=true impede desativar a exigência de MFA administrativo.",
      );
    }
    return;
  }
  throw new ServiceError(400, "UNKNOWN_SETTING_KEY", `Chave de configuração desconhecida: ${key}.`);
}

export function validateRolePermissionChange(role: Role, permission: Permission, grant: boolean): void {
  if (role === "PLAYER" && grant && permission.startsWith("admin:")) {
    throw new ServiceError(
      403,
      "PLAYER_ADMIN_PERMISSION_FORBIDDEN",
      "Segregação estática: o papel PLAYER não pode receber permissões administrativas.",
    );
  }
  if (grant) {
    if (permission === "admin:permissions:write" && role !== "SUPER_ADMIN") {
      throw new ServiceError(
        403,
        "PRIVILEGED_PERMISSION_FORBIDDEN",
        "Segregação estática: apenas SUPER_ADMIN pode deter admin:permissions:write.",
      );
    }
    if (
      (permission === "admin:users:role" || permission === "admin:settings:write") &&
      ROLE_HIERARCHY[role] < ROLE_HIERARCHY.ADMIN
    ) {
      throw new ServiceError(
        403,
        "PRIVILEGED_PERMISSION_FORBIDDEN",
        `Segregação estática: permissão ${permission} restrita a papéis de nível ADMIN ou superior.`,
      );
    }
    if (permission === "admin:users:read_pii" && ROLE_HIERARCHY[role] < ROLE_HIERARCHY.COMPLIANCE) {
      throw new ServiceError(
        403,
        "PRIVILEGED_PERMISSION_FORBIDDEN",
        "Segregação estática: admin:users:read_pii restrita a COMPLIANCE, ADMIN ou SUPER_ADMIN.",
      );
    }
  }
  if (role === "SUPER_ADMIN" && !grant && permission === "admin:permissions:write") {
    throw new ServiceError(
      403,
      "SUPER_ADMIN_LOCKOUT_PREVENTED",
      "Não é permitido remover admin:permissions:write do papel SUPER_ADMIN.",
    );
  }
}

export function insertApprovalRequestTx(
  db: DatabaseSync,
  actor: AuthenticatedActor,
  input: {
    actionType: ApprovalActionType;
    targetResourceType: string;
    targetResourceId: string;
    payload: Record<string, unknown>;
    justification: string;
  },
  ipHash: string,
) {
  const justification = assertSafeText(input.justification, "justification");
  if (justification.length < 10) {
    throw new ServiceError(400, "JUSTIFICATION_TOO_SHORT", "Justificativa deve ter pelo menos 10 caracteres.");
  }

  const id = `apr_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO approval_requests (
      id, action_type, target_resource_type, target_resource_id, payload_json,
      justification, maker_id, maker_role, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
  ).run(
    id,
    input.actionType,
    input.targetResourceType,
    input.targetResourceId,
    JSON.stringify(input.payload),
    justification,
    actor.id,
    actor.role,
    now,
  );

  logAuditEvent(db, {
    actorId: actor.id,
    actorRole: actor.role,
    sessionId: actor.sessionId,
    action: "APPROVAL_REQUEST_CREATED",
    resourceType: "approval_request",
    resourceId: id,
    outcome: "SUCCESS",
    justification,
    ipHash,
    after: { actionType: input.actionType, targetResourceId: input.targetResourceId, payload: input.payload },
  });

  return db.prepare("SELECT * FROM approval_requests WHERE id = ?").get(id);
}

export function createApprovalRequest(
  actor: AuthenticatedActor,
  input: {
    actionType: ApprovalActionType;
    targetResourceType: string;
    targetResourceId: string;
    payload: Record<string, unknown>;
    justification: string;
  },
  ipHash: string,
) {
  const db = getDb();
  return runInTransaction(db, () => insertApprovalRequestTx(db, actor, input, ipHash));
}

function executeApprovedPayload(
  db: DatabaseSync,
  reqRow: {
    id: string;
    action_type: ApprovalActionType;
    target_resource_id: string;
    payload_json: string;
    maker_id: string;
  },
  checker: AuthenticatedActor,
  now: string,
) {
  const payload = JSON.parse(reqRow.payload_json) as Record<string, unknown>;

  switch (reqRow.action_type) {
    case "USER_STATUS_CHANGE": {
      const targetId = reqRow.target_resource_id;
      const nextStatus = payload.status as UserStatus | undefined;
      if (!nextStatus) {
        throw new ServiceError(400, "MISSING_TARGET_STATUS", "Estado alvo ausente na solicitação.");
      }
      const target = db
        .prepare("SELECT role, status, self_excluded_until FROM users WHERE id = ?")
        .get(targetId) as { role: Role; status: UserStatus; self_excluded_until: string | null } | undefined;
      if (!target) throw new ServiceError(404, "TARGET_USER_NOT_FOUND", "Usuário alvo não encontrado.");
      if (target.status === "CLOSED") {
        throw new ServiceError(409, "ACCOUNT_CLOSED_IMMUTABLE", "Contas encerradas são imutáveis e não podem ser reativadas.");
      }
      if (
        target.status === "SELF_EXCLUDED" &&
        nextStatus === "ACTIVE" &&
        target.self_excluded_until &&
        Date.parse(target.self_excluded_until) > Date.now() &&
        checker.role !== "COMPLIANCE" &&
        checker.role !== "SUPER_ADMIN"
      ) {
        throw new ServiceError(
          403,
          "SELF_EXCLUSION_COMPLIANCE_ONLY",
          "Reativação durante período ativo de autoexclusão exige aprovação de COMPLIANCE ou SUPER_ADMIN.",
        );
      }
      if (ROLE_HIERARCHY[checker.role] < ROLE_HIERARCHY[target.role]) {
        throw new ServiceError(403, "ROLE_HIERARCHY_VIOLATION", "Hierarquia insuficiente para alterar este usuário.");
      }
      db.prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?").run(nextStatus, now, targetId);
      if (nextStatus !== "ACTIVE") {
        db.prepare(
          "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'ADMIN_STATUS_CHANGE', revoked_by = ? WHERE user_id = ?",
        ).run(now, checker.id, targetId);
        db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
          now,
          targetId,
        );
      }
      break;
    }

    case "USER_ROLE_CHANGE": {
      const targetId = reqRow.target_resource_id;
      const nextRole = payload.role as Role | undefined;
      if (!nextRole) {
        throw new ServiceError(400, "MISSING_TARGET_ROLE", "Papel alvo ausente na solicitação.");
      }
      const target = db.prepare("SELECT role, status FROM users WHERE id = ?").get(targetId) as
        | { role: Role; status: UserStatus }
        | undefined;
      if (!target) throw new ServiceError(404, "TARGET_USER_NOT_FOUND", "Usuário alvo não encontrado.");
      if (target.status === "CLOSED") {
        throw new ServiceError(409, "ACCOUNT_CLOSED_IMMUTABLE", "Contas encerradas não podem mudar de papel.");
      }
      if (ROLE_HIERARCHY[checker.role] < ROLE_HIERARCHY[target.role]) {
        throw new ServiceError(403, "ROLE_HIERARCHY_VIOLATION", "Hierarquia insuficiente para alterar o papel deste usuário.");
      }
      if (nextRole === "SUPER_ADMIN" && checker.role !== "SUPER_ADMIN") {
        throw new ServiceError(403, "SUPER_ADMIN_REQUIRED", "Apenas SUPER_ADMIN pode aprovar promoção para SUPER_ADMIN.");
      }
      db.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?").run(nextRole, now, targetId);
      db.prepare(
        "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = 'ROLE_CHANGED', revoked_by = ? WHERE user_id = ?",
      ).run(now, checker.id, targetId);
      db.prepare("UPDATE refresh_token_history SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?").run(
        now,
        targetId,
      );
      break;
    }

    case "ROLE_PERMISSION_UPDATE": {
      const role = reqRow.target_resource_id as Role;
      const permission = payload.permission as Permission;
      const grant = Boolean(payload.grant);
      if (checker.role !== "SUPER_ADMIN" && ROLE_HIERARCHY[checker.role] <= ROLE_HIERARCHY[role]) {
        throw new ServiceError(
          403,
          "ROLE_HIERARCHY_VIOLATION",
          "Apenas SUPER_ADMIN ou operador de hierarquia estritamente superior pode aprovar alteração de permissão neste papel.",
        );
      }
      validateRolePermissionChange(role, permission, grant);
      if (grant) {
        db.prepare(
          "INSERT OR IGNORE INTO role_permissions (role, permission, granted_by, updated_at) VALUES (?, ?, ?, ?)",
        ).run(role, permission, checker.id, now);
      } else {
        db.prepare("DELETE FROM role_permissions WHERE role = ? AND permission = ?").run(role, permission);
      }
      break;
    }

    case "ENV_SETTINGS_UPDATE": {
      const key = reqRow.target_resource_id;
      const value = String(payload.value);
      validateEnvSettingValue(key, value);
      db.prepare("UPDATE env_settings SET value = ?, updated_by = ?, updated_at = ? WHERE key = ?").run(
        value.trim(),
        checker.id,
        now,
        key,
      );
      break;
    }

    case "REWARD_CAMPAIGN_ACTIVATE": {
      const campaignId = reqRow.target_resource_id;
      const targetStatus = String(payload.targetStatus || "ACTIVE");
      db.prepare("UPDATE reward_campaigns SET status = ?, activated_by = ?, updated_at = ? WHERE id = ?").run(
        targetStatus,
        checker.id,
        now,
        campaignId,
      );
      break;
    }

    case "REWARD_GRANT": {
      const grantId = reqRow.target_resource_id;
      const grant = db.prepare("SELECT * FROM reward_grants WHERE id = ?").get(grantId) as
        | { id: string; user_id: string; campaign_id: string; points_amount: number; status: string }
        | undefined;
      if (!grant || grant.status !== "PENDING_APPROVAL") {
        throw new ServiceError(409, "INVALID_GRANT_STATE", "Concessão não está pendente de aprovação.");
      }
      // Revalidação obrigatória no momento da efetivação (anti-TOCTOU)
      const target = db
        .prepare(
          `SELECT u.status, v.eligibility_status, v.risk_tier, c.status as campaign_status
           FROM users u
           JOIN user_verifications v ON v.user_id = u.id
           JOIN reward_campaigns c ON c.id = ?
           WHERE u.id = ?`,
        )
        .get(grant.campaign_id, grant.user_id) as
        | { status: UserStatus; eligibility_status: string; risk_tier: string; campaign_status: string }
        | undefined;

      if (
        !target ||
        target.campaign_status !== "ACTIVE" ||
        target.status !== "ACTIVE" ||
        target.eligibility_status === "SELF_EXCLUDED" ||
        target.eligibility_status === "SUSPENDED" ||
        target.risk_tier === "HIGH" ||
        target.risk_tier === "CRITICAL"
      ) {
        throw new ServiceError(
          403,
          "PLAYER_INELIGIBLE",
          "Usuário ou campanha tornou-se inelegível antes da aprovação da concessão.",
        );
      }

      db.prepare("UPDATE reward_grants SET status = 'GRANTED', checker_id = ? WHERE id = ?").run(checker.id, grantId);
      db.prepare(
        `UPDATE reward_wallets
         SET points_balance = points_balance + ?, lifetime_granted = lifetime_granted + ?, updated_at = ?
         WHERE user_id = ?`,
      ).run(grant.points_amount, grant.points_amount, now, grant.user_id);
      break;
    }

    case "REWARD_REVOKE": {
      const grantId = reqRow.target_resource_id;
      const reason = String(payload.reason || "Revogação administrativa aprovada");
      const grant = db.prepare("SELECT * FROM reward_grants WHERE id = ?").get(grantId) as
        | { id: string; user_id: string; points_amount: number; status: string }
        | undefined;
      if (!grant || grant.status !== "GRANTED") {
        throw new ServiceError(409, "INVALID_GRANT_STATE", "Apenas concessões ativas (GRANTED) podem ser revogadas.");
      }
      db.prepare(
        "UPDATE reward_grants SET status = 'REVOKED', revoked_by = ?, revoked_at = ?, revocation_reason = ? WHERE id = ?",
      ).run(checker.id, now, reason, grantId);
      db.prepare(
        `UPDATE reward_wallets
         SET points_balance = MAX(0, points_balance - ?), lifetime_revoked = lifetime_revoked + ?, updated_at = ?
         WHERE user_id = ?`,
      ).run(grant.points_amount, grant.points_amount, now, grant.user_id);
      break;
    }
  }
}

export function approveRequest(
  checker: AuthenticatedActor,
  approvalId: string,
  note: string,
  ipHash: string,
) {
  const db = getDb();
  const safeNote = assertSafeText(note || "Aprovado após verificação", "note");

  let sodFailure: { code: string; reason: string; actionType: ApprovalActionType } | null = null;

  const updated = runInTransaction(db, () => {
    const reqRow = db.prepare("SELECT * FROM approval_requests WHERE id = ?").get(approvalId) as
      | {
          id: string;
          action_type: ApprovalActionType;
          target_resource_type: string;
          target_resource_id: string;
          payload_json: string;
          maker_id: string;
          status: string;
        }
      | undefined;

    if (!reqRow) throw new ServiceError(404, "APPROVAL_NOT_FOUND", "Solicitação de aprovação não encontrada.");
    if (reqRow.status !== "PENDING") {
      throw new ServiceError(409, "APPROVAL_ALREADY_DECIDED", `Solicitação já finalizada com status ${reqRow.status}.`);
    }

    const sod = canActAsChecker(reqRow.maker_id, checker.id, checker.role, reqRow.action_type);
    if (!sod.allowed) {
      sodFailure = {
        code: sod.code || "SOD_VIOLATION",
        reason: sod.reason || "Aprovação bloqueada por segregação de funções.",
        actionType: reqRow.action_type,
      };
      return null;
    }

    const now = new Date().toISOString();
    executeApprovedPayload(db, reqRow, checker, now);

    const upd = db
      .prepare(
        `UPDATE approval_requests
         SET status = 'APPROVED', checker_id = ?, checker_role = ?, checker_note = ?, decided_at = ?, executed_at = ?
         WHERE id = ? AND status = 'PENDING'`,
      )
      .run(checker.id, checker.role, safeNote, now, now, approvalId);
    if (Number(upd.changes) !== 1) {
      throw new ServiceError(409, "APPROVAL_ALREADY_DECIDED", "Solicitação já decidida concorrentemente.");
    }

    logAuditEvent(db, {
      actorId: checker.id,
      actorRole: checker.role,
      sessionId: checker.sessionId,
      action: "APPROVAL_REQUEST_APPROVED",
      resourceType: reqRow.target_resource_type,
      resourceId: reqRow.target_resource_id,
      outcome: "SUCCESS",
      justification: safeNote,
      ipHash,
      after: { approvalId, actionType: reqRow.action_type, makerId: reqRow.maker_id, checkerId: checker.id },
    });

    return db.prepare("SELECT * FROM approval_requests WHERE id = ?").get(approvalId);
  });

  if (sodFailure !== null) {
    const f: { code: string; reason: string; actionType: ApprovalActionType } = sodFailure;
    runInTransaction(db, () => {
      logAuditEvent(db, {
        actorId: checker.id,
        actorRole: checker.role,
        sessionId: checker.sessionId,
        action: "SOD_CHECKER_BLOCKED",
        resourceType: "approval_request",
        resourceId: approvalId,
        outcome: "DENIED",
        ipHash,
        after: { code: f.code },
      });
      if (f.code === "SOD_VIOLATION") {
        emitSecurityAlert(db, {
          severity: "HIGH",
          alertType: "SELF_APPROVAL_ATTEMPT",
          userId: checker.id,
          actorId: checker.id,
          ipHash,
          summary: `Tentativa de autoaprovação Maker-Checker bloqueada (${checker.syntheticHandle}).`,
          details: { approvalId, actionType: f.actionType },
        });
      }
    });
    throw new ServiceError(403, f.code, f.reason);
  }

  return updated;
}

export function rejectRequest(checker: AuthenticatedActor, approvalId: string, note: string, ipHash: string) {
  const db = getDb();
  const safeNote = assertSafeText(note, "note");
  if (safeNote.length < 5) {
    throw new ServiceError(400, "NOTE_REQUIRED", "Informe o motivo da rejeição.");
  }

  return runInTransaction(db, () => {
    const reqRow = db.prepare("SELECT * FROM approval_requests WHERE id = ?").get(approvalId) as
      | { id: string; action_type: ApprovalActionType; target_resource_id: string; maker_id: string; status: string }
      | undefined;
    if (!reqRow) throw new ServiceError(404, "APPROVAL_NOT_FOUND", "Solicitação não encontrada.");
    if (reqRow.status !== "PENDING") throw new ServiceError(409, "APPROVAL_ALREADY_DECIDED", "Solicitação já decidida.");

    const sod = canActAsChecker(reqRow.maker_id, checker.id, checker.role, reqRow.action_type);
    if (!sod.allowed && sod.code !== "SOD_VIOLATION") {
      throw new ServiceError(403, sod.code || "FORBIDDEN", sod.reason || "Sem permissão para decidir.");
    }

    const now = new Date().toISOString();
    const upd = db
      .prepare(
        "UPDATE approval_requests SET status = 'REJECTED', checker_id = ?, checker_role = ?, checker_note = ?, decided_at = ? WHERE id = ? AND status = 'PENDING'",
      )
      .run(checker.id, checker.role, safeNote, now, approvalId);
    if (Number(upd.changes) !== 1) {
      throw new ServiceError(409, "APPROVAL_ALREADY_DECIDED", "Solicitação já decidida.");
    }

    // Limpa estados pendentes acoplados para não travar cota/campanha
    if (reqRow.action_type === "REWARD_GRANT") {
      db.prepare(
        "UPDATE reward_grants SET status = 'REVOKED', revoked_by = ?, revoked_at = ?, revocation_reason = ? WHERE id = ? AND status = 'PENDING_APPROVAL'",
      ).run(checker.id, now, `APPROVAL_REJECTED: ${safeNote}`, reqRow.target_resource_id);
    } else if (reqRow.action_type === "REWARD_CAMPAIGN_ACTIVATE") {
      db.prepare(
        "UPDATE reward_campaigns SET status = 'INACTIVE', updated_at = ? WHERE id = ? AND status = 'PENDING_APPROVAL'",
      ).run(now, reqRow.target_resource_id);
    }

    logAuditEvent(db, {
      actorId: checker.id,
      actorRole: checker.role,
      sessionId: checker.sessionId,
      action: "APPROVAL_REQUEST_REJECTED",
      resourceType: "approval_request",
      resourceId: approvalId,
      outcome: "SUCCESS",
      justification: safeNote,
      ipHash,
    });

    return db.prepare("SELECT * FROM approval_requests WHERE id = ?").get(approvalId);
  });
}
