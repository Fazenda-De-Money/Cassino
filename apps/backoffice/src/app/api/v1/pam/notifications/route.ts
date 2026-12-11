import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest } from "@/lib/security/guard";
import {
  listPlayerNotifications,
  NOTIFICATION_STATUSES,
  OPERATIONAL_NOTIFICATION_TYPES,
  type NotificationStatus,
  type OperationalNotificationType,
} from "@/lib/services/player-notifications-service";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:notifications:read" });
  if (!auth.ok) return auth.response;
  try {
    const sp = req.nextUrl.searchParams;
    const statusRaw = sp.get("status");
    const typeRaw = sp.get("type");
    const status = NOTIFICATION_STATUSES.includes(statusRaw as NotificationStatus)
      ? (statusRaw as NotificationStatus)
      : undefined;
    const type = OPERATIONAL_NOTIFICATION_TYPES.includes(typeRaw as OperationalNotificationType)
      ? (typeRaw as OperationalNotificationType)
      : undefined;
    const page = Number(sp.get("page") ?? 1) || 1;
    const pageSize = Number(sp.get("pageSize") ?? 15) || 15;
    return NextResponse.json(listPlayerNotifications(auth.actor.id, { status, type, page, pageSize }));
  } catch (err) {
    return handleApiError(err);
  }
}
