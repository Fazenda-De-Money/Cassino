import type { Permission } from "@/lib/types";

/**
 * Capacidades do CMS/Analytics → permissão oficial do contrato SECURITY-03 (bootstrap V2).
 * Sem permissão → 403 (fail-closed). A interface apenas esconde botões; nunca é a autorização.
 * Maker-checker é independente de permissão: quem criou/editou a versão não a revisa nem publica.
 */
export const CMS_CAPABILITIES = {
  "content.read": { permission: "admin:content:read", mfa: false },
  "content.draft": { permission: "admin:content:write", mfa: true },
  "content.review": { permission: "admin:content:publish", mfa: true },
  "content.publish": { permission: "admin:content:publish", mfa: true },
  "content.archive": { permission: "admin:content:archive", mfa: true },
  "content.assets.purge": { permission: "admin:content:archive", mfa: true },
  "analytics.read": { permission: "admin:analytics:read", mfa: false },
  "reports.export": { permission: "admin:analytics:export", mfa: true },
  "reports.audit": { permission: "admin:audit:read", mfa: false },
} as const satisfies Record<string, { permission: Permission; mfa: boolean }>;

export type CmsCapability = keyof typeof CMS_CAPABILITIES;

export function capabilityPermission(cap: CmsCapability): Permission {
  return CMS_CAPABILITIES[cap].permission;
}
