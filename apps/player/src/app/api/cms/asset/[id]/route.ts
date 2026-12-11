import { NextRequest, NextResponse } from "next/server";
import { getPlayerServerConfig } from "@/lib/server/config";

const WIDTHS = new Set([240, 390, 480, 768, 1280, 1920]);

/** Proxy same-origin das imagens publicadas: o navegador nunca vê a porta/URL do Backoffice e a CSP não muda. */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const w = Number(req.nextUrl.searchParams.get("w"));
  if (!/^cma_[a-f0-9]{32}$/.test(id) || !WIDTHS.has(w)) return new NextResponse(null, { status: 404 });
  const cfg = getPlayerServerConfig();
  if (!cfg.pamInternalBffSecret) return new NextResponse(null, { status: 404 });
  try {
    const res = await fetch(`${cfg.pamBaseUrl}/api/v1/internal/content/assets/${id}?w=${w}`, {
      headers: { "x-corezero-internal-client": "player-bff", "x-corezero-internal-auth": cfg.pamInternalBffSecret },
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok || res.headers.get("content-type") !== "image/webp") {
      await res.body?.cancel();
      return new NextResponse(null, { status: 404 });
    }
    return new NextResponse(res.body, {
      headers: {
        "content-type": "image/webp",
        // id é endereçado por conteúdo (nova imagem = novo id = nova URL). Sem stale-while-revalidate: após arquivamento
        // ou revogação na origem, cópias em cache expiram em até 5 min (não há purga retroativa em navegadores).
        "cache-control": "public, max-age=300, must-revalidate",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
