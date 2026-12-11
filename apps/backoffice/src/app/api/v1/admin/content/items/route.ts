import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { CONTENT_TYPES, DraftBodySchema } from "@/lib/cms/model";
import { createContent, listContent } from "@/lib/cms/service";
import { getClientIpHash } from "@/lib/security/guard";

const CreateSchema = DraftBodySchema.extend({ type: z.enum(CONTENT_TYPES) }).strict();

export async function GET(req: NextRequest) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  const type = req.nextUrl.searchParams.get("type");
  const parsed = type ? z.enum(CONTENT_TYPES).safeParse(type) : null;
  if (parsed && !parsed.success) return NextResponse.json({ items: [] });
  return NextResponse.json({ items: listContent(getDb(), parsed?.data) });
}

export async function POST(req: NextRequest) {
  const auth = authorizeCapability(req, "content.draft");
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, CreateSchema);
    const item = createContent(getDb(), { actor: auth.actor, ipHash: getClientIpHash(req) }, body.type, body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
