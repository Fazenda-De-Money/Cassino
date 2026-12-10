import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { emitSecurityAlert, logAuditEvent } from "@/lib/security/audit";
import { getCookiesForContext, resolveRequestContext, verifyCsrfRequest } from "@/lib/security/csrf";
import { type SessionContext, sha256Hex, verifyAccessToken } from "@/lib/security/jwt";
import { getRolePermissions, hasPermission, isAdminRole } from "@/lib/security/rbac";
import { requirePrivateAdminPerimeter, verifyPrivateAdminPerimeter } from "@/lib/security/private-admin-perimeter";
import type { AuthenticatedActor, Permission, Role, UserStatus } from "@/lib/types";

export interface GuardOptions {
  permission?: Permission;
  allowRoles?: Role[];
  requireAdmin?: boolean;
  requireCsrf?: boolean;
  requireMfaStepUp?: boolean;
  resourceOwnerId?: string;
}

export function getClientIpHash(req: NextRequest): string {
  const trustProxy = process.env.IGC_TRUST_PROXY === "true";
  const fwd = trustProxy ? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1" : "127.0.0.1";
  return sha256Hex(fwd).slice(0, 24);
}

export function getUserAgentInfo(req: NextRequest): { hash: string; label: string } {
  const ua = req.headers.get("user-agent") || "unknown-client";
  return {
    hash: sha256Hex(ua).slice(0, 24),
    label: ua.slice(0, 120),
  };
}

export function jsonError(status: number, code: string, message: string, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}

export function authorizeRequest(
  req: NextRequest,
  options: GuardOptions = {},
): { ok: true; actor: AuthenticatedActor } | { ok: false; response: NextResponse } {
  const db = getDb();
  const ipHash = getClientIpHash(req);
  const context = resolveRequestContext(req);
  if (context === "ADMIN") {
    const perimeter = verifyPrivateAdminPerimeter(req);
    if (!perimeter.ok) {
      logAuditEvent(db, {
        actorId: null,
        actorRole: null,
        action: "ADMIN_PERIMETER_BYPASS_BLOCKED",
        resourceType: "admin_perimeter",
        outcome: "DENIED",
        ipHash,
        after: { reason: perimeter.reason, path: req.nextUrl.pathname },
      });
      return { ok: false, response: requirePrivateAdminPerimeter(req)! };
    }
  }
  if (options.requireAdmin && context !== "ADMIN") {
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN_ADMIN_CONTEXT", "Rotas administrativas exigem contexto direto do Backoffice."),
    };
  }

  const cookieNames = getCookiesForContext(context);
  const rawToken =
    req.cookies.get(cookieNames.access)?.value ||
    (req.headers.get("authorization")?.startsWith("Bearer ") ? req.headers.get("authorization")!.slice(7) : "");

  if (!rawToken) {
    return { ok: false, response: jsonError(401, "UNAUTHENTICATED", "Sessão não autenticada.") };
  }

  // 1. Validar assinatura, issuer, audience e contexto do JWT
  const payload = verifyAccessToken(rawToken, context);
  if (!payload) {
    return { ok: false, response: jsonError(401, "INVALID_TOKEN", "Token de acesso inválido, incompatível ou expirado.") };
  }

  // 2. Validar sessão viva e session_scope no banco (nunca confiar apenas no JWT)
  const session = db
    .prepare(
      `SELECT id, user_id, family_id, session_scope, access_jti, csrf_token, mfa_verified,
              idle_expires_at, expires_at, revoked_at
       FROM sessions WHERE id = ?`,
    )
    .get(payload.sid) as
    | {
        id: string;
        user_id: string;
        family_id: string;
        session_scope: SessionContext;
        access_jti: string;
        csrf_token: string;
        mfa_verified: number;
        idle_expires_at: string;
        expires_at: string;
        revoked_at: string | null;
      }
    | undefined;

  const nowMs = Date.now();
  if (
    !session ||
    session.session_scope !== context ||
    session.user_id !== payload.sub ||
    session.access_jti !== payload.jti ||
    session.revoked_at !== null ||
    Date.parse(session.expires_at) <= nowMs ||
    Date.parse(session.idle_expires_at) <= nowMs
  ) {
    return { ok: false, response: jsonError(401, "SESSION_INVALID", "Sessão expirada, incompatível ou revogada.") };
  }

  // 3. Validar estado ativo e papel atual do usuário no banco
  const user = db
    .prepare(
      `SELECT id, email, synthetic_handle, display_name, role, status, declared_birth_year, mfa_enabled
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
        declared_birth_year: number;
        mfa_enabled: number;
      }
    | undefined;

  if (!user || user.status !== "ACTIVE") {
    return {
      ok: false,
      response: jsonError(403, "ACCOUNT_NOT_ACTIVE", "Conta suspensa, autoexcluída ou encerrada."),
    };
  }

  if (context === "ADMIN" && !isAdminRole(user.role)) {
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN_ADMIN_ONLY", "Contas de jogador não podem acessar o contexto administrativo."),
    };
  }
  if (context === "PLAYER" && isAdminRole(user.role)) {
    return {
      ok: false,
      response: jsonError(403, "ADMIN_ROLE_FORBIDDEN_IN_PLAYER", "Operadores devem autenticar-se exclusivamente em admin.localhost."),
    };
  }

  // 4. CSRF em métodos mutáveis
  const method = req.method.toUpperCase();
  const needsCsrf =
    options.requireCsrf !== undefined ? options.requireCsrf : method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  if (needsCsrf && !verifyCsrfRequest(req, session.csrf_token, context)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "CSRF_BLOCKED",
      resourceType: "http_endpoint",
      resourceId: req.nextUrl.pathname,
      outcome: "DENIED",
      ipHash,
    });
    return { ok: false, response: jsonError(403, "CSRF_VALIDATION_FAILED", "Validação CSRF falhou.") };
  }

  // 5. Escopo administrativo & RBAC
  if (options.requireAdmin && !isAdminRole(user.role)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "ADMIN_ACCESS_DENIED",
      resourceType: "admin_route",
      resourceId: req.nextUrl.pathname,
      outcome: "DENIED",
      ipHash,
    });
    emitSecurityAlert(db, {
      severity: "HIGH",
      alertType: "UNAUTHORIZED_ADMIN_ACCESS",
      userId: user.id,
      actorId: user.id,
      ipHash,
      summary: `Tentativa de acesso administrativo por conta ${user.role} (${user.synthetic_handle}).`,
      details: { path: req.nextUrl.pathname, method },
    });
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN_ADMIN_ONLY", "Acesso restrito a operadores autorizados."),
    };
  }

  if (options.allowRoles && !options.allowRoles.includes(user.role)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "ROLE_ACCESS_DENIED",
      resourceType: "endpoint",
      resourceId: req.nextUrl.pathname,
      outcome: "DENIED",
      ipHash,
    });
    return { ok: false, response: jsonError(403, "FORBIDDEN_ROLE", "Papel sem autorização para esta operação.") };
  }

  if (options.permission && !hasPermission(db, user.role, options.permission)) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "PERMISSION_DENIED",
      resourceType: "permission",
      resourceId: options.permission,
      outcome: "DENIED",
      ipHash,
      after: { path: req.nextUrl.pathname },
    });
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN_PERMISSION", `Permissão necessária ausente: ${options.permission}.`),
    };
  }

  // 6. Step-up MFA obrigatório para Admin (fail-closed: sem bypass de produção ou configuração permissiva)
  if (options.requireAdmin) {
    const adminMfaRow = db
      .prepare("SELECT value FROM env_settings WHERE key = 'admin_require_mfa'")
      .get() as { value: string } | undefined;
    const isCorruptedOrMissing = !adminMfaRow || (adminMfaRow.value !== "true" && adminMfaRow.value !== "false");
    if (isCorruptedOrMissing) {
      emitSecurityAlert(db, {
        severity: "CRITICAL",
        alertType: "CORRUPTED_SECURITY_SETTING",
        userId: user.id,
        actorId: user.id,
        ipHash,
        summary: "Configuração admin_require_mfa ausente ou corrompida; aplicando bloqueio fail-closed.",
      });
    }
    const adminMfaEnforced = true;
    if (adminMfaEnforced && (user.mfa_enabled !== 1 || session.mfa_verified !== 1)) {
      logAuditEvent(db, {
        actorId: user.id,
        actorRole: user.role,
        sessionId: session.id,
        action: "ADMIN_MFA_REQUIRED",
        resourceType: "admin_route",
        resourceId: req.nextUrl.pathname,
        outcome: "DENIED",
        ipHash,
      });
      return {
        ok: false,
        response: jsonError(
          403,
          "ADMIN_MFA_REQUIRED",
          "A política admin_require_mfa exige MFA ativo e verificado nesta sessão.",
        ),
      };
    }
  }

  if (options.requireMfaStepUp) {
    if (user.mfa_enabled !== 1) {
      return {
        ok: false,
        response: jsonError(403, "MFA_ENROLLMENT_REQUIRED", "Ative o MFA (TOTP) antes de executar esta operação."),
      };
    }
    if (session.mfa_verified !== 1) {
      return {
        ok: false,
        response: jsonError(403, "MFA_STEP_UP_REQUIRED", "Confirme o segundo fator (TOTP) para prosseguir."),
      };
    }
  }

  // 7. Propriedade do recurso (Object-Level Authorization / Anti-BOLA)
  if (options.resourceOwnerId && options.resourceOwnerId !== user.id) {
    logAuditEvent(db, {
      actorId: user.id,
      actorRole: user.role,
      sessionId: session.id,
      action: "BOLA_IDOR_BLOCKED",
      resourceType: "player_resource",
      resourceId: options.resourceOwnerId,
      outcome: "DENIED",
      ipHash,
      after: { path: req.nextUrl.pathname },
    });
    emitSecurityAlert(db, {
      severity: "HIGH",
      alertType: "BOLA_IDOR_ATTEMPT",
      userId: options.resourceOwnerId,
      actorId: user.id,
      ipHash,
      summary: `Tentativa de acesso horizontal (BOLA/IDOR) ao recurso de ${options.resourceOwnerId}.`,
      details: { path: req.nextUrl.pathname },
    });
    return {
      ok: false,
      response: jsonError(403, "BOLA_ACCESS_DENIED", "Acesso negado ao recurso de terceiro."),
    };
  }

  // Atualiza idle timeout deslizante
  const idleMinutesRow = db
    .prepare("SELECT value FROM env_settings WHERE key = 'session_idle_minutes'")
    .get() as { value: string } | undefined;
  const idleMinutes = Math.max(5, Number(idleMinutesRow?.value || 30));
  const nowIso = new Date(nowMs).toISOString();
  const nextIdleIso = new Date(nowMs + idleMinutes * 60 * 1000).toISOString();
  db.prepare("UPDATE sessions SET last_active_at = ?, idle_expires_at = ? WHERE id = ?").run(
    nowIso,
    nextIdleIso,
    session.id,
  );

  return {
    ok: true,
    actor: {
      id: user.id,
      email: user.email,
      syntheticHandle: user.synthetic_handle,
      displayName: user.display_name,
      role: user.role,
      status: user.status,
      requiresBirthYear: user.role === "PLAYER" && (!user.declared_birth_year || user.declared_birth_year < 1920),
      mfaEnabled: user.mfa_enabled === 1,
      sessionId: session.id,
      familyId: session.family_id,
      mfaVerified: session.mfa_verified === 1,
      csrfToken: session.csrf_token,
      permissions: getRolePermissions(db, user.role),
    },
  };
}
