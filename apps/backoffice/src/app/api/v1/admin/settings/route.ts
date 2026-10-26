import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createApprovalRequest, validateEnvSettingValue } from "@/lib/services/maker-checker-service";

const SettingSchema = z
  .object({
    key: z.enum([
      "session_idle_minutes",
      "session_max_hours",
      "brute_force_max_attempts",
      "brute_force_lockout_minutes",
      "admin_require_mfa",
      "lab_banner_enabled",
    ]),
    value: z.string().min(1).max(32),
    justification: z.string().min(10).max(240),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:settings:read" });
  if (!auth.ok) return auth.response;
  const db = getDb();
  const items = db.prepare("SELECT * FROM env_settings ORDER BY key ASC").all();
  return NextResponse.json({ items });
}

export async function PATCH(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:settings:write", requireMfaStepUp: true });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, SettingSchema);
    validateEnvSettingValue(body.key, body.value);
    const approval = createApprovalRequest(
      auth.actor,
      {
        actionType: "ENV_SETTINGS_UPDATE",
        targetResourceType: "env_setting",
        targetResourceId: body.key,
        payload: { value: body.value },
        justification: body.justification,
      },
      getClientIpHash(req),
    );
    return NextResponse.json({ approval, pendingApproval: true }, { status: 202 });
  } catch (err) {
    return handleApiError(err);
  }
}
