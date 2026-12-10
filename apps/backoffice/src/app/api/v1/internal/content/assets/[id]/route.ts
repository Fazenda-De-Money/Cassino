import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getAsset, pickVariant, variantFile } from "@/lib/cms/assets";
import { publishedSnapshot } from "@/lib/cms/service";
import { isVerifiedInternalPlayerBff } from "@/lib/security/csrf";
import { jsonError } from "@/lib/security/guard";

/** Serve ao Player apenas imagens referenciadas por conteúdo publicado e vigente; rascunhos não vazam. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isVerifiedInternalPlayerBff(req)) return jsonError(401, "INTERNAL_CLIENT_REQUIRED", "Cliente interno não autenticado.");
  const { id } = await context.params;
  const db = getDb();
  if (!publishedSnapshot(db).assetIds.includes(id)) return jsonError(404, "CMS_ASSET_NOT_PUBLISHED", "Imagem indisponível.");
  const asset = getAsset(db, id);
  const variant = asset && pickVariant(asset, Number(req.nextUrl.searchParams.get("w")));
  if (!variant || !fs.existsSync(variantFile(variant.sha256))) return jsonError(404, "CMS_ASSET_NOT_FOUND", "Imagem indisponível.");
  return new NextResponse(new Uint8Array(fs.readFileSync(variantFile(variant.sha256))), {
    headers: { "content-type": "image/webp", etag: `"${variant.sha256}"`, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
