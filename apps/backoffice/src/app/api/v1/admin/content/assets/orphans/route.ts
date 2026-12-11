import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeCapability } from "@/lib/cms/access";
import { ORPHAN_GRACE_DAYS, listOrphanAssets, purgeOrphanAssets } from "@/lib/cms/assets";
import { ensureCmsSchema } from "@/lib/cms/service";
import { logAuditEvent } from "@/lib/security/audit";
import { getClientIpHash } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  const db = getDb();
  ensureCmsSchema(db);
  return NextResponse.json({ graceDays: ORPHAN_GRACE_DAYS, items: listOrphanAssets(db).map((a) => ({ id: a.id, role: a.role, createdAt: a.created_at, bytes: a.bytes_in })) });
}

export async function DELETE(req: NextRequest) {
  const auth = authorizeCapability(req, "content.assets.purge");
  if (!auth.ok) return auth.response;
  const db = getDb();
  ensureCmsSchema(db);
  const removed = purgeOrphanAssets(db);
  logAuditEvent(db, {
    actorId: auth.actor.id,
    actorRole: auth.actor.role,
    sessionId: auth.actor.sessionId,
    action: "CMS_ORPHAN_ASSETS_PURGED",
    resourceType: "cms_asset",
    resourceId: null,
    outcome: "SUCCESS",
    ipHash: getClientIpHash(req),
    after: { removed },
  });
  return NextResponse.json({ removed });
}
