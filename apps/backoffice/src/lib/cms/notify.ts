import { resolveInternalBffSecret } from "@/lib/security/csrf";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * Invalida o cache de conteúdo publicado no Player após publicar/arquivar.
 * Falha silenciosa: o Player expira o cache sozinho (revalidate curto), então a publicação nunca fica bloqueada.
 */
export async function notifyPlayerContentChanged(): Promise<boolean> {
  const raw = process.env.PLAYER_INTERNAL_URL;
  const secret = resolveInternalBffSecret();
  if (!raw || !secret) return false;
  let url: URL;
  try {
    url = new URL("/api/internal/cms/revalidate", raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" || !LOOPBACK.has(url.hostname)) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "x-corezero-internal-client": "backoffice-cms", "x-corezero-internal-auth": secret },
      signal: AbortSignal.timeout(1500),
    });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}
