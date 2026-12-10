import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import {
  createPlayerTicket,
  listPlayerTickets,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketStatus,
} from "@/lib/services/support-service";

const CreateTicketSchema = z.object({
  category: z.enum(TICKET_CATEGORIES),
  subject: z.string().trim().min(5).max(140),
  message: z.string().trim().min(10).max(4000),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  idempotencyKey: z.string().trim().max(80).optional(),
});

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:read" });
  if (!auth.ok) return auth.response;
  try {
    const sp = req.nextUrl.searchParams;
    const statusRaw = sp.get("status");
    const categoryRaw = sp.get("category");
    const status = TICKET_STATUSES.includes(statusRaw as TicketStatus) ? (statusRaw as TicketStatus) : undefined;
    const category = TICKET_CATEGORIES.includes(categoryRaw as TicketCategory)
      ? (categoryRaw as TicketCategory)
      : undefined;
    const page = Number(sp.get("page") ?? 1) || 1;
    const pageSize = Number(sp.get("pageSize") ?? 10) || 10;
    return NextResponse.json(listPlayerTickets(auth.actor.id, { status, category, page, pageSize }));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, CreateTicketSchema);
    const headerKey = req.headers.get("idempotency-key") ?? undefined;
    const result = createPlayerTicket({
      actor: auth.actor,
      category: body.category,
      subject: body.subject,
      message: body.message,
      priority: body.priority,
      idempotencyKey: body.idempotencyKey ?? headerKey,
      ipHash: getClientIpHash(req),
    });
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
