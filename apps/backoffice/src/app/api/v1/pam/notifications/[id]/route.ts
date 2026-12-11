import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { NOTIFICATION_STATUSES, updatePlayerNotificationStatus } from "@/lib/services/player-notifications-service";

const PatchNotificationSchema = z.object({
  status: z.enum(NOTIFICATION_STATUSES),
});

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, PatchNotificationSchema);
    const updated = updatePlayerNotificationStatus(auth.actor, id, body.status, getClientIpHash(req));
    return NextResponse.json({ notification: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
