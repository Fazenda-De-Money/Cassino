import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import {
  listAdminTickets,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/services/support-service";
import { SUPPORT_ACTION_PERMISSION, authorizeSupportAdmin } from "@/lib/support/support-authz";

export async function GET(req: NextRequest) {
  const auth = authorizeSupportAdmin(req, SUPPORT_ACTION_PERMISSION.listTickets);
  if (!auth.ok) return auth.response;
  try {
    const sp = req.nextUrl.searchParams;
    const statusRaw = sp.get("status");
    const categoryRaw = sp.get("category");
    const priorityRaw = sp.get("priority");
    return NextResponse.json(
      listAdminTickets({
        q: sp.get("q") ?? undefined,
        status: TICKET_STATUSES.includes(statusRaw as TicketStatus) ? (statusRaw as TicketStatus) : undefined,
        category: TICKET_CATEGORIES.includes(categoryRaw as TicketCategory) ? (categoryRaw as TicketCategory) : undefined,
        priority: TICKET_PRIORITIES.includes(priorityRaw as TicketPriority) ? (priorityRaw as TicketPriority) : undefined,
        assignedTo: sp.get("assignedTo") ?? undefined,
        page: Number(sp.get("page") ?? 1) || 1,
        pageSize: Number(sp.get("pageSize") ?? 15) || 15,
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
