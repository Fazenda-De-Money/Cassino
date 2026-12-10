import type { NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import type { Permission } from "@/lib/types";

/**
 * Capacidades do CMS/Analytics e a permissão que as autoriza no servidor.
 *
 * `target` = permissão definitiva pedida ao Terminal A (manifesto em reports/admin-platform-01).
 * `interim` = permissão já registrada usada até o contrato SECURITY-03 existir.
 * shortcut: mapa provisório; trocar `interim` por `target` quando o registro central incluir as novas permissões.
 * Sem permissão → 403 (fail-closed). A interface apenas esconde botões; nunca é a autorização.
 */
export const CMS_CAPABILITIES = {
  "content.read": { target: "admin:content:read", interim: "admin:settings:read", mfa: false },
  "content.draft": { target: "admin:content:draft", interim: "admin:settings:write", mfa: true },
  "content.review": { target: "admin:content:review", interim: "admin:approvals:decide", mfa: true },
  "content.publish": { target: "admin:content:publish", interim: "admin:approvals:decide", mfa: true },
  "content.assets.purge": { target: "admin:content:publish", interim: "admin:settings:write", mfa: true },
  "analytics.read": { target: "admin:analytics:read", interim: "admin:dashboard:read", mfa: false },
  "reports.export": { target: "admin:reports:export", interim: "admin:audit:read", mfa: true },
  "reports.audit": { target: "admin:audit:read", interim: "admin:audit:read", mfa: false },
} as const satisfies Record<string, { target: string; interim: Permission; mfa: boolean }>;

export type CmsCapability = keyof typeof CMS_CAPABILITIES;

export function capabilityPermission(cap: CmsCapability): Permission {
  return CMS_CAPABILITIES[cap].interim;
}

export function authorizeCapability(req: NextRequest, cap: CmsCapability) {
  const def = CMS_CAPABILITIES[cap];
  return authorizeRequest(req, { requireAdmin: true, permission: def.interim, requireMfaStepUp: def.mfa });
}
