import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { DraftBodySchema } from "@/lib/cms/model";
import { getContent, saveDraft } from "@/lib/cms/service";
import { getClientIpHash } from "@/lib/security/guard";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, context: Params) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const db = getDb();
    const item = getContent(db, id);
    const history = db
      .prepare(
        `SELECT a.created_at, a.action, a.outcome, a.actor_role, u.synthetic_handle AS actor, a.justification, a.before_json, a.after_json
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
         WHERE a.resource_type = 'cms_item' AND a.resource_id = ? ORDER BY a.seq DESC LIMIT 200`,
      )
      .all(id);
    return NextResponse.json({ item, history });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest, context: Params) {
  const auth = authorizeCapability(req, "content.draft");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, DraftBodySchema);
    return NextResponse.json({ item: saveDraft(getDb(), { actor: auth.actor, ipHash: getClientIpHash(req) }, id, body) });
  } catch (err) {
    return handleApiError(err);
  }
}
