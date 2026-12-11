/**
 * Navegação canônica de retorno dos jogos.
 * O card do jogo envia `?from=<rota interna>`; a página do jogo valida o destino aqui antes de usá-lo.
 * Sem contexto válido, o retorno é sempre o catálogo oficial (nunca history.back() às cegas).
 */
export const GAME_RETURN_FALLBACK = "/catalog";

/** Prefixos que não podem ser destino de retorno: auth, APIs, outros jogos e previews legados. */
const BLOCKED_PREFIXES = [
  "/api",
  "/login",
  "/register",
  "/recover",
  "/demos",
  "/jogos",
  "/simulation",
  "/wallet/deposit",
  "/auth-preview",
  "/design-lab",
  "/mobile-shell-preview",
  "/storybook",
  "/diagnostics",
  "/admin",
];

const LEGACY_CANONICAL_MAP: Record<string, string> = {
  "/profile": "/account/profile",
  "/settings": "/account/preferences",
  "/security": "/account/security",
  "/history": "/account/history",
  "/help": "/account/support",
};

export function resolveGameReturn(raw: string | null | undefined, fallback: string = GAME_RETURN_FALLBACK): string {
  if (!raw || raw.length > 512) return fallback;
  const value = raw.trim();
  // Só caminhos internos: bloqueia //host, \\, esquemas (javascript:, https:) e caracteres de controle.
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(value, "http://player.local");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://player.local") return fallback;
  const path = url.pathname.toLowerCase();
  if (BLOCKED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) return fallback;
  const canonicalPath = LEGACY_CANONICAL_MAP[path] ?? url.pathname;
  return `${canonicalPath}${url.search}`;
}

/** Link do jogo carregando o contexto de origem (categoria, busca e filtros vão na query de `from`). */
export function gameHref(href: string, from: string): string {
  const safe = resolveGameReturn(from);
  if (safe === GAME_RETURN_FALLBACK && from !== GAME_RETURN_FALLBACK) return href;
  return `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(safe)}`;
}

const SCROLL_KEY = "eb:scroll:";

/** Guarda a rolagem da lista de origem para restaurar no retorno do jogo. */
export function rememberScroll(from: string) {
  try {
    window.sessionStorage.setItem(SCROLL_KEY + from, String(Math.round(window.scrollY)));
  } catch {
    /* armazenamento indisponível: retorno funciona sem restaurar a rolagem */
  }
}

/** Consome (uma vez) a rolagem guardada para a rota atual. */
export function takeScroll(path: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(SCROLL_KEY + path);
    if (raw === null) return null;
    window.sessionStorage.removeItem(SCROLL_KEY + path);
    const y = Number(raw);
    return Number.isFinite(y) && y >= 0 ? y : null;
  } catch {
    return null;
  }
}
