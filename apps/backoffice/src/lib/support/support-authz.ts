import type { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import type { AuthenticatedActor, Permission } from "@/lib/types";

/**
 * Permissões oficiais do contrato SECURITY-03 (bootstrap V2) para o módulo de suporte.
 * Não há permissões dedicadas para notas internas ou anexos no contrato: notas internas usam
 * `admin:support:reply` (escrita e leitura: quem só lê chamados não vê notas; nunca expostas ao Player);
 * anexos usam `admin:support:read`, mas o download continua bloqueado pela quarentena.
 */
export const SUPPORT_PERMISSIONS = ["admin:support:read", "admin:support:reply", "admin:support:assign", "admin:support:close"] as const;
export type SupportPermission = (typeof SUPPORT_PERMISSIONS)[number] & Permission;

export const SUPPORT_ACTION_PERMISSION = {
  listTickets: "admin:support:read",
  readTicket: "admin:support:read",
  readInternalNotes: "admin:support:reply",
  readAttachment: "admin:support:read",
  replyPublic: "admin:support:reply",
  writeInternalNote: "admin:support:reply",
  assignOrStatus: "admin:support:assign",
  closeOrResolve: "admin:support:close",
} as const satisfies Record<string, SupportPermission>;

/**
 * Guard fail-closed do módulo /api/v1/admin/support/*: sessão ADMIN, MFA (aplicado pelo guard central)
 * e a permissão granular exata registrada em role_permissions. Sem grant → 403. Sem fallback.
 */
export function authorizeSupportAdmin(
  req: NextRequest,
  permission: SupportPermission,
): { ok: true; actor: AuthenticatedActor } | { ok: false; response: NextResponse } {
  return authorizeRequest(req, { requireAdmin: true, permission });
}
