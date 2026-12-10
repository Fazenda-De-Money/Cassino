import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { REVOCATION_REASONS, getAsset, pickVariant, revokeAsset, variantFile } from "@/lib/cms/assets";
import { notifyPlayerContentChanged } from "@/lib/cms/notify";
import { ensureCmsSchema } from "@/lib/cms/service";
import { getClientIpHash, jsonError } from "@/lib/security/guard";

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

const RevokeBody = z.object({ reason: z.enum(REVOCATION_REASONS), justification: z.string().trim().min(10).max(240) }).strict();

/** Revogação por segurança/privacidade/licença: desliga na origem, auditada, MFA + permissão de arquivamento. */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  let body: z.infer<typeof RevokeBody>;
  try {
    body = await parseJsonBody(req.clone() as NextRequest, RevokeBody);
  } catch (err) {
    return handleApiError(err);
  }
  const auth = authorizeCapability(req, "content.assets.purge");
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const revocation = revokeAsset(getDb(), { actor: auth.actor, ipHash: getClientIpHash(req) }, id, body.reason, body.justification);
    return NextResponse.json({ revocation, playerNotified: await notifyPlayerContentChanged() });
  } catch (err) {
    return handleApiError(err);
  }
}
