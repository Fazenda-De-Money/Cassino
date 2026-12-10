import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { CMS_CACHE_TAG } from "@/lib/server/cms";
import { resolvePlayerInternalBffSecret } from "@/lib/server/config";

/** Chamado pelo Backoffice após publicar/arquivar. Só aceita o cliente interno com o segredo compartilhado. */
export async function POST(req: NextRequest) {
  const expected = resolvePlayerInternalBffSecret();
  const provided = req.headers.get("x-corezero-internal-auth") ?? "";
  const ok =
    req.headers.get("x-corezero-internal-client") === "backoffice-cms" &&
    !!expected &&
    provided.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: { code: "INTERNAL_CLIENT_REQUIRED" } }, { status: 401 });
  revalidateTag(CMS_CACHE_TAG, { expire: 0 });
  return NextResponse.json({ revalidated: true });
}
