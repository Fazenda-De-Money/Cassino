import type { NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";
import { CMS_CAPABILITIES, type CmsCapability } from "./capabilities";

export { CMS_CAPABILITIES, capabilityPermission, type CmsCapability } from "./capabilities";

export function authorizeCapability(req: NextRequest, cap: CmsCapability) {
  const def = CMS_CAPABILITIES[cap];
  return authorizeRequest(req, { requireAdmin: true, permission: def.permission, requireMfaStepUp: def.mfa });
}
