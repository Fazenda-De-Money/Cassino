export const state = {
  catalog: null,
  favorites: [],
  account: null,
  category: "todos",
  query: "",
  sort: "title_asc",
  page: 1,
  pageSize: 12,
  drawerOpen: false,
  drawerTrigger: null,
  mobileSearchOpen: false,
  statusMsg: "",
  lastCatalogHref: "/",
  lastScrollY: 0,
};

export function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function esc(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
  return data;
}

export function syncParamsFromUrl() {
  const sp = new URLSearchParams(window.location.search);
  state.category = sp.get("category") || "todos";
  state.query = sp.get("q") || "";
  state.sort = sp.get("sort") || "title_asc";
  state.page = Math.max(1, Number(sp.get("page") || 1) || 1);
}

export function filteredGames() {
  const games = state.catalog?.games || [];
  const q = normalizeText(state.query);
  const out = games.filter((g) => {
    if (state.category === "destaques" && !g.featured) return false;
    if (state.category !== "todos" && state.category !== "destaques" && g.category !== state.category) return false;
    if (!q) return true;
    const hay = normalizeText(`${g.title} ${g.subtitle} ${g.category} ${g.sourceType} ${(g.aliases || []).join(" ")}`);
    return hay.includes(q);
  });
  out.sort((a, b) => {
    if (state.sort === "recent_desc") return b.addedAt.localeCompare(a.addedAt);
    return a.title.localeCompare(b.title, "pt-BR");
  });
  return out;
}

export async function toggleFavorite(slug, simulateError = false) {
  const prev = [...state.favorites];
  const exists = prev.includes(slug);
  state.favorites = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
  state.statusMsg = exists ? "Removido dos favoritos." : "Adicionado aos favoritos.";
  try {
    const res = await api("/api/favorites", {
      method: "POST",
      headers: simulateError ? { "x-simulate-error": "1" } : {},
      body: JSON.stringify({ slug }),
    });
    state.favorites = res.favorites;
  } catch (err) {
    state.favorites = prev;
    state.statusMsg = err.message;
  }
}
