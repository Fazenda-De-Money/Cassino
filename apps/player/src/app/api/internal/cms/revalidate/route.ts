import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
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
  // A página pré-renderizada sem o fetch (build sem segredo/CMS fora) não fica associada à tag: invalida as rotas também.
  for (const path of ["/", "/ajuda"]) revalidatePath(path);
  return NextResponse.json({ revalidated: true });
}
