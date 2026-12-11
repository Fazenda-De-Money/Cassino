import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getAsset } from "@/lib/cms/assets";
import { publishedSnapshot } from "@/lib/cms/service";
import { isVerifiedInternalPlayerBff } from "@/lib/security/csrf";
import { jsonError } from "@/lib/security/guard";

/** Contrato Player ← CMS: só versões PUBLISHED e vigentes. Exige o BFF interno autenticado (nunca o navegador). */
export async function GET(req: NextRequest) {
  if (!isVerifiedInternalPlayerBff(req)) return jsonError(401, "INTERNAL_CLIENT_REQUIRED", "Cliente interno não autenticado.");
  const db = getDb();
  const snap = publishedSnapshot(db);
  if (req.headers.get("if-none-match") === `"${snap.etag}"`) return new NextResponse(null, { status: 304 });
  const assets = Object.fromEntries(
    snap.assetIds.map((id) => {
      const a = getAsset(db, id);
      const variants = a ? (JSON.parse(a.variants_json) as { width: number; height: number }[]) : [];
      return [id, variants.map((v) => ({ width: v.width, height: v.height }))];
    }),
  );
  return NextResponse.json(
    { contractVersion: 1, generatedAt: new Date().toISOString(), etag: snap.etag, nextChange: snap.nextChange, items: snap.items, assets },
    { headers: { etag: `"${snap.etag}"`, "cache-control": "no-store" } },
  );
}
