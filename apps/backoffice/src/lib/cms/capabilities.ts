import type { Permission } from "@/lib/types";

/**
 * Capacidades do CMS/Analytics e a permissão que as autoriza no servidor.
 *
 * `target` = permissão do registro central do Terminal A (SECURITY-03, bootstrap v2, commit 47429cd5 — ainda não integrado
 *   nesta base). `interim` = permissão já registrada nesta base, usada até a integração.
 * shortcut: mapa provisório; trocar `interim` por `target` quando SECURITY-03 for integrado (manifesto em reports/admin-platform-01).
 * Sem permissão → 403 (fail-closed). A interface apenas esconde botões; nunca é a autorização.
 */
export const CMS_CAPABILITIES = {
  "content.read": { target: "admin:content:read", interim: "admin:settings:read", mfa: false },
  "content.draft": { target: "admin:content:write", interim: "admin:settings:write", mfa: true },
  "content.review": { target: "admin:content:publish", interim: "admin:approvals:decide", mfa: true },
  "content.publish": { target: "admin:content:publish", interim: "admin:approvals:decide", mfa: true },
  "content.archive": { target: "admin:content:archive", interim: "admin:approvals:decide", mfa: true },
  "content.assets.purge": { target: "admin:content:archive", interim: "admin:settings:write", mfa: true },
  "analytics.read": { target: "admin:analytics:read", interim: "admin:dashboard:read", mfa: false },
  "reports.export": { target: "admin:analytics:export", interim: "admin:audit:read", mfa: true },
  "reports.audit": { target: "admin:audit:read", interim: "admin:audit:read", mfa: false },
} as const satisfies Record<string, { target: string; interim: Permission; mfa: boolean }>;

export type CmsCapability = keyof typeof CMS_CAPABILITIES;

export function capabilityPermission(cap: CmsCapability): Permission {
  return CMS_CAPABILITIES[cap].interim;
}
