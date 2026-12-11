import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { rollbackContent } from "@/lib/cms/service";
import { getClientIpHash } from "@/lib/security/guard";

const Body = z.object({ toVersion: z.number().int().min(1), reason: z.string().min(10).max(240) }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeCapability(req, "content.draft");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, Body);
    return NextResponse.json({ item: rollbackContent(getDb(), { actor: auth.actor, ipHash: getClientIpHash(req) }, id, body.toVersion, body.reason) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
