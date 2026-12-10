import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { type CmsCapability, authorizeCapability } from "@/lib/cms/access";
import { notifyPlayerContentChanged } from "@/lib/cms/notify";
import { transitionContent } from "@/lib/cms/service";
import { getClientIpHash } from "@/lib/security/guard";

const ACTION_CAPABILITY: Record<"submit" | "reject" | "approve" | "publish" | "archive", CmsCapability> = {
  submit: "content.draft",
  reject: "content.review",
  approve: "content.review",
  publish: "content.publish",
  archive: "content.archive",
};

const Body = z.object({ action: z.enum(["submit", "reject", "approve", "publish", "archive"]), reason: z.string().max(240).optional() }).strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  let body: z.infer<typeof Body>;
  try {
    body = await parseJsonBody(req.clone() as NextRequest, Body);
  } catch (err) {
    return handleApiError(err);
  }
  const auth = authorizeCapability(req, ACTION_CAPABILITY[body.action]);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const item = transitionContent(getDb(), { actor: auth.actor, ipHash: getClientIpHash(req) }, id, body.action, body.reason?.trim() || null);
    const playerNotified = body.action === "publish" || body.action === "archive" ? await notifyPlayerContentChanged() : null;
    return NextResponse.json({ item, playerNotified });
  } catch (err) {
    return handleApiError(err);
  }
}
