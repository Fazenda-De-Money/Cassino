import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { authorizeCapability } from "@/lib/cms/access";
import { getAsset, pickVariant, variantFile } from "@/lib/cms/assets";
import { ensureCmsSchema } from "@/lib/cms/service";
import { jsonError } from "@/lib/security/guard";

/** Preview administrativo de qualquer imagem (inclusive de rascunhos), sempre autenticado. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  const db = getDb();
  ensureCmsSchema(db);
  const { id } = await context.params;
  const asset = getAsset(db, id);
  const variant = asset && pickVariant(asset, Number(req.nextUrl.searchParams.get("w")));
  if (!variant || !fs.existsSync(variantFile(variant.sha256))) return jsonError(404, "CMS_ASSET_NOT_FOUND", "Imagem não encontrada.");
  return new NextResponse(new Uint8Array(fs.readFileSync(variantFile(variant.sha256))), {
    headers: { "content-type": "image/webp", "cache-control": "private, max-age=300", "x-content-type-options": "nosniff", "content-disposition": "inline" },
  });
}
