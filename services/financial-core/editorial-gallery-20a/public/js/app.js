import { handleAccountSubmit, renderAccountPage } from "./account.js";
import { renderArtAuditPage, renderBottomNav, renderDemoPage, renderDrawer, renderFavoritesPage, renderGamesPage, renderHeader, renderHome } from "./components.js";
import { api, state, syncParamsFromUrl, toggleFavorite } from "./state.js";

const headerEl = document.getElementById("site-header");
const mainEl = document.getElementById("main-content");
const bottomNavEl = document.getElementById("bottom-nav");
const drawerRoot = document.getElementById("drawer-root");
let searchTimer = null;

function routeInfo() {
  const p = window.location.pathname;
  if (p.startsWith("/demo/")) return { view: "demo", slug: decodeURIComponent(p.slice(6)), stage: true };
  if (p === "/games") return { view: "games", stage: false };
  if (p === "/favorites") return { view: "favorites", stage: false };
  if (p === "/art-audit") return { view: "art-audit", stage: false };
  if (p === "/account" || p.startsWith("/account/")) {
    const sec = p === "/account" ? "profile" : p.slice(9);
    return { view: "account", subSection: sec || "profile", stage: false };
  }
  return { view: "home", stage: false };
}

function render(preserveFocusId = null, selStart = null, selEnd = null) {
  const info = routeInfo();
  document.body.dataset.stageMode = String(info.stage);
  document.body.dataset.drawerOpen = String(state.drawerOpen);
  document.body.dataset.reducedMotion = String(Boolean(state.account?.preferences?.reducedMotion));
  headerEl.innerHTML = renderHeader(window.location.pathname);
  bottomNavEl.innerHTML = renderBottomNav(window.location.pathname);
  if (info.view === "games") mainEl.innerHTML = renderGamesPage();
  else if (info.view === "favorites") mainEl.innerHTML = renderFavoritesPage();
  else if (info.view === "demo") mainEl.innerHTML = renderDemoPage(info.slug);
  else if (info.view === "account") mainEl.innerHTML = renderAccountPage(info.subSection);
  else if (info.view === "art-audit") mainEl.innerHTML = renderArtAuditPage();
  else mainEl.innerHTML = renderHome();

  drawerRoot.hidden = !state.drawerOpen;
  drawerRoot.innerHTML = state.drawerOpen ? renderDrawer() : "";

  if (preserveFocusId) {
    const target = document.getElementById(preserveFocusId);
    if (target) {
      target.focus({ preventScroll: true });
      if (selStart !== null && typeof target.setSelectionRange === "function") {
        target.setSelectionRange(selStart, selEnd ?? selStart);
      }
    }
  }
}

function navigate(href, { replace = false, focusMain = false } = {}) {
  const cur = window.location.pathname + window.location.search;
  if (!window.location.pathname.startsWith("/demo/")) {
    state.lastCatalogHref = cur;
    state.lastScrollY = window.scrollY;
  }
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
  syncParamsFromUrl();
  render();
  if (focusMain) mainEl.focus({ preventScroll: true });
}

function closeDrawer(restoreFocus = true) {
  state.drawerOpen = false;
  render();
  if (restoreFocus) headerEl.querySelector('[data-action="open-drawer"]')?.focus();
}

function applyUrlFilters(preserveFocusId = null, selStart = null, selEnd = null) {
  const base = window.location.pathname === "/games" ? "/games" : "/";
  const sp = new URLSearchParams();
  if (state.category && state.category !== "todos") sp.set("category", state.category);
  if (state.query) sp.set("q", state.query);
  if (state.sort && state.sort !== "title_asc") sp.set("sort", state.sort);
  const qs = sp.toString();
  window.history.replaceState(null, "", qs ? `${base}?${qs}` : base);
  render(preserveFocusId, selStart, selEnd);
}

document.addEventListener("click", async (ev) => {
  if (ev.target.closest(".skip-link")) {
    setTimeout(() => mainEl.focus(), 0);
    return;
  }
  const favBtn = ev.target.closest('[data-action="favorite"]');
  if (favBtn) {
    ev.preventDefault();
    ev.stopPropagation();
    await toggleFavorite(favBtn.dataset.slug);
    return render();
  }
  const actEl = ev.target.closest("[data-action]");
  if (actEl) {
    const act = actEl.dataset.action;
    if (act === "open-drawer") {
      state.drawerOpen = true;
      render();
      return drawerRoot.querySelector("button, a")?.focus();
    }
    if (act === "close-drawer") return closeDrawer(true);
    if (act === "toggle-mobile-search") {
      state.mobileSearchOpen = !state.mobileSearchOpen;
      render();
      return document.getElementById("mobile-search-input")?.focus();
    }
    if (act === "clear-search") {
      state.query = "";
      state.page = 1;
      state.statusMsg = "Busca limpa.";
      return applyUrlFilters(actEl.closest(".panel") ? "mobile-search-input" : "catalog-search-input");
    }
    if (act === "category") {
      state.category = actEl.dataset.category || "todos";
      state.page = 1;
      return applyUrlFilters();
    }
    if (act === "clear-filters") {
      state.category = "todos";
      state.query = "";
      state.sort = "title_asc";
      state.page = 1;
      state.statusMsg = "Filtros limpos.";
      return applyUrlFilters();
    }
    if (act === "load-more") { state.page += 1; return render(); }
    if (act === "revoke-session") {
      const res = await api("/api/account/revoke-session", { method: "POST", body: JSON.stringify({ sessionId: actEl.dataset.sessionId }) });
      state.account.security.sessions = res.sessions;
      state.statusMsg = "Sessão revogada.";
      return render();
    }
    if (act === "read-notif" || act === "read-all-notifs") {
      const res = await api("/api/account/notifications/read", { method: "POST", body: JSON.stringify(act === "read-all-notifs" ? { all: true } : { id: actEl.dataset.notifId }) });
      state.account.notifications = res.notifications;
      state.account.unreadCount = res.unreadCount;
      return render();
    }
    if (act === "logout") {
      const res = await api("/api/account/logout", { method: "POST" });
      state.account.loggedIn = res.loggedIn;
      state.statusMsg = "Sessão sintética encerrada.";
      return render();
    }
    if (act === "login-synthetic") {
      const res = await api("/api/account/login-synthetic", { method: "POST" });
      state.account.loggedIn = res.loggedIn;
      state.statusMsg = "Sessão sintética restaurada.";
      return render();
    }
    if (act === "back-to-catalog") {
      ev.preventDefault();
      navigate(state.lastCatalogHref, { focusMain: true });
      return window.scrollTo(0, state.lastScrollY);
    }
  }
  if (ev.target === drawerRoot) return closeDrawer(true);
  const nav = ev.target.closest("a[data-nav]");
  if (nav) {
    ev.preventDefault();
    if (nav.hasAttribute("data-close-drawer")) state.drawerOpen = false;
    navigate(nav.getAttribute("href"), { focusMain: true });
  }
});

document.addEventListener("input", (ev) => {
  const el = ev.target;
  if (el.matches('[data-action="search-input"], #header-search-input')) {
    const val = el.value;
    const focusId = el.id;
    const sStart = el.selectionStart;
    const sEnd = el.selectionEnd;
    for (const peer of document.querySelectorAll('[data-action="search-input"], #header-search-input')) {
      if (peer !== el) peer.value = val;
    }
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = val;
      state.page = 1;
      applyUrlFilters(focusId, sStart, sEnd);
    }, 180);
  }
});

document.addEventListener("change", async (ev) => {
  const el = ev.target;
  if (el.matches('[data-action="sort"]')) { state.sort = el.value; return applyUrlFilters(); }
  if (el.matches('[data-action="pref-toggle"]')) {
    const res = await api("/api/account/preferences", { method: "PATCH", body: JSON.stringify({ [el.dataset.field]: el.checked }) });
    state.account.preferences = res.preferences;
    state.statusMsg = "Preferência atualizada.";
    return render();
  }
  if (el.matches('[data-action="priv-toggle"]')) {
    const res = await api("/api/account/privacy", { method: "PATCH", body: JSON.stringify({ [el.dataset.field]: el.checked }) });
    state.account.privacy = res.privacy;
    state.statusMsg = "Privacidade atualizada.";
    return render();
  }
});

document.addEventListener("submit", async (ev) => {
  const form = ev.target;
  if (form.matches('[data-action="global-search"]')) {
    ev.preventDefault();
    state.query = new FormData(form).get("q") || "";
    return navigate(state.query ? `/games?q=${encodeURIComponent(state.query)}` : "/games", { focusMain: true });
  }
  if (form.closest("#main-content")) {
    ev.preventDefault();
    try { await handleAccountSubmit(form); } catch (err) { state.statusMsg = err.message; }
    render();
  }
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    if (state.drawerOpen) return closeDrawer(true);
    if (state.mobileSearchOpen) {
      state.mobileSearchOpen = false;
      render();
      return headerEl.querySelector('[data-action="toggle-mobile-search"]')?.focus();
    }
  }
  if (ev.key === "Tab" && state.drawerOpen) {
    const focusables = [...drawerRoot.querySelectorAll("button, a[href]")];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }
  if ((ev.key === "ArrowRight" || ev.key === "ArrowLeft") && document.activeElement?.closest(".cat-bar")) {
    const chips = [...document.querySelectorAll(".cat-bar .chip")];
    const idx = chips.indexOf(document.activeElement);
    if (idx >= 0) {
      ev.preventDefault();
      const next = (idx + (ev.key === "ArrowRight" ? 1 : -1) + chips.length) % chips.length;
      chips[next].focus();
    }
  }
});

window.addEventListener("popstate", () => { syncParamsFromUrl(); render(); });

async function boot() {
  syncParamsFromUrl();
  const [cat, fav, acc] = await Promise.all([api("/api/catalog"), api("/api/favorites"), api("/api/account/state")]);
  state.catalog = cat;
  state.favorites = fav.favorites;
  state.account = acc;
  render();
}

boot().catch((err) => { mainEl.innerHTML = `<section class="panel"><h1>Erro de inicialização</h1><p>${err.message}</p></section>`; });
