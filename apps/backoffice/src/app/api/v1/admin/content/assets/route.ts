import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { handleApiError } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { ASSET_ROLES, type AssetRole, MAX_ASSET_BYTES, ingestAsset, listAssets } from "@/lib/cms/assets";
import { ensureCmsSchema } from "@/lib/cms/service";
import { logAuditEvent } from "@/lib/security/audit";
import { getClientIpHash, jsonError } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  const db = getDb();
  ensureCmsSchema(db);
  const offset = Number(req.nextUrl.searchParams.get("offset") ?? 0) || 0;
  const items = listAssets(db, 100, offset).map((a) => ({ ...a, variants: JSON.parse(a.variants_json), variants_json: undefined }));
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const auth = authorizeCapability(req, "content.draft");
  if (!auth.ok) return auth.response;
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (!declared || declared > MAX_ASSET_BYTES + 64 * 1024) return jsonError(413, "CMS_ASSET_SIZE", "Envio acima de 2 MB ou sem tamanho declarado.");
  const db = getDb();
  ensureCmsSchema(db);
  try {
    const form = await req.formData();
    const file = form.get("file");
    const role = String(form.get("role") ?? "");
    if (!(file instanceof File) || !(role in ASSET_ROLES)) return jsonError(400, "VALIDATION_ERROR", "Arquivo e tipo de imagem são obrigatórios.");
    const { asset, deduplicated } = await ingestAsset(db, auth.actor.id, {
      role: role as AssetRole,
      declaredMime: file.type,
      originalName: file.name,
      provenance: String(form.get("provenance") ?? "") as "own-production" | "licensed",
      licenseRef: form.get("licenseRef") ? String(form.get("licenseRef")) : null,
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    logAuditEvent(db, {
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      sessionId: auth.actor.sessionId,
      action: deduplicated ? "CMS_ASSET_DEDUPLICATED" : "CMS_ASSET_UPLOADED",
      resourceType: "cms_asset",
      resourceId: asset.id,
      outcome: "SUCCESS",
      ipHash: getClientIpHash(req),
      after: { role: asset.role, sha256: asset.original_sha256, width: asset.width, height: asset.height, provenance: asset.provenance },
    });
    return NextResponse.json({ asset: { ...asset, variants: JSON.parse(asset.variants_json) }, deduplicated }, { status: deduplicated ? 200 : 201 });
  } catch (err) {
    const res = handleApiError(err);
    if (res.status === 400) {
      logAuditEvent(db, {
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        sessionId: auth.actor.sessionId,
        action: "CMS_ASSET_REJECTED",
        resourceType: "cms_asset",
        resourceId: null,
        outcome: "DENIED",
        ipHash: getClientIpHash(req),
        after: { code: (err as { code?: string }).code ?? "INVALID" },
      });
    }
    return res;
  }
}
