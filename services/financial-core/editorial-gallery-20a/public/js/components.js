import { icon } from "./icons.js";
import { esc, filteredGames, state } from "./state.js";

const ROUTE_CAT_LABELS = { slots: "Slots demonstrativos", mesa: "Mesa / Clássicos", outros: "Outros" };
const CAT_ICONS = { todos: "grid", destaques: "sparkles", slots: "layers", mesa: "dice", outros: "compass" };

export function renderHeader(pathname) {
  const unread = state.account?.unreadCount || 0;
  const navItem = (href, label, match) =>
    `<a class="nav-link" href="${href}" data-nav ${match ? 'aria-current="page"' : ""}>${label}</a>`;
  return `
    <div class="container header-inner">
      <div class="header-left">
        <button class="icon-btn menu-toggle" type="button" data-action="open-drawer" aria-label="Abrir menu" aria-expanded="${state.drawerOpen}" aria-controls="drawer-panel">${icon("menu", 22)}</button>
        <a class="brand-link" href="/" data-nav ${pathname === "/" ? 'aria-current="page"' : ""}>
          <img src="/art/brand/logo_simbolo.svg" alt="" width="28" height="28" />
          <span class="brand-text"><strong>ESMERALDA</strong><span>BET</span></span>
        </a>
        <nav class="desktop-nav" aria-label="Menu principal">
          ${navItem("/", "Início", pathname === "/")}
          ${navItem("/games", "Jogos", pathname === "/games")}
          ${navItem("/favorites", "Favoritos", pathname === "/favorites")}
          ${navItem("/account", "Minha conta", pathname.startsWith("/account"))}
        </nav>
      </div>
      <div class="header-right">
        <form class="header-search" role="search" data-action="global-search">
          <div class="search-wrap">
            ${icon("search", 18)}
            <label class="sr-only" for="header-search-input">Buscar jogos</label>
            <input id="header-search-input" class="input-field" type="search" name="q" placeholder="Buscar jogos" value="${esc(state.query)}" />
            ${state.query ? `<button class="icon-btn search-clear" type="button" data-action="clear-search" aria-label="Limpar busca">${icon("close", 16)}</button>` : ""}
          </div>
        </form>
        <button class="icon-btn" type="button" data-action="toggle-mobile-search" aria-label="Buscar jogos" aria-expanded="${state.mobileSearchOpen}">${icon("search", 20)}</button>
        <a class="icon-btn" href="/account/notifications" data-nav aria-label="Notificações${unread ? ` (${unread} não lidas)` : ""}">
          ${icon("bell", 20)}${unread > 0 ? `<span class="badge-dot" data-testid="notif-badge">${unread}</span>` : ""}
        </a>
        <a class="icon-btn avatar-btn" href="/account" data-nav aria-label="${state.account?.loggedIn ? "Minha conta" : "Entrar na conta"}">
          <span class="avatar-circle">${icon("user", 18)}</span>
          <span class="account-label">${state.account?.loggedIn ? "Conta" : "Entrar"}</span>
        </a>
      </div>
    </div>`;
}

export function renderBottomNav(pathname) {
  const item = (href, label, ico, active) =>
    `<a class="bottom-item" href="${href}" data-nav ${active ? 'aria-current="page"' : ""}>${icon(ico, 22)}<span>${label}</span></a>`;
  return [
    item("/", "Início", "home", pathname === "/"),
    item("/games", "Jogos", "gamepad", pathname === "/games"),
    item("/favorites", "Favoritos", "heart", pathname === "/favorites"),
    item("/account", "Conta", "user", pathname.startsWith("/account")),
  ].join("");
}

export function renderDrawer() {
  return `
    <div id="drawer-panel" class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div class="section-head">
        <strong id="drawer-title">Menu Esmeralda Bet</strong>
        <button class="icon-btn" type="button" data-action="close-drawer" aria-label="Fechar menu">${icon("close", 20)}</button>
      </div>
      <a class="nav-link" href="/" data-nav data-close-drawer>${icon("home", 18)}<span>Início</span></a>
      <a class="nav-link" href="/games" data-nav data-close-drawer>${icon("gamepad", 18)}<span>Todos os jogos</span></a>
      <a class="nav-link" href="/games?category=slots" data-nav data-close-drawer>${icon("layers", 18)}<span>Slots demonstrativos</span></a>
      <a class="nav-link" href="/games?category=mesa" data-nav data-close-drawer>${icon("dice", 18)}<span>Mesa / Clássicos</span></a>
      <a class="nav-link" href="/favorites" data-nav data-close-drawer>${icon("heart", 18)}<span>Favoritos</span></a>
      <a class="nav-link" href="/account" data-nav data-close-drawer>${icon("user", 18)}<span>Minha conta</span></a>
      <a class="nav-link" href="/account/notifications" data-nav data-close-drawer>${icon("bell", 18)}<span>Notificações</span></a>
      <a class="nav-link" href="/art-audit" data-nav data-close-drawer>${icon("compass", 18)}<span>Auditoria artística (20A.1)</span></a>
      <p class="homolog-strip"><span class="homolog-dot" aria-hidden="true"></span><span>Homologação privada • sem dinheiro real</span></p>
    </div>`;
}

export function renderCard(game, eager = false) {
  const fav = state.favorites.includes(game.slug);
  const label = `${fav ? "Remover dos favoritos" : "Favoritar"} ${game.title}`;
  return `
    <article class="game-card" data-slug="${esc(game.slug)}" data-embedded="${game.embeddedTitle}">
      <button class="fav-btn" type="button" data-action="favorite" data-slug="${esc(game.slug)}" aria-pressed="${fav}" aria-label="${esc(label)}">
        <span class="fav-visual" data-filled="${fav}">${icon(fav ? "heartFilled" : "heart", 16)}</span>
      </button>
      <a class="card-link" href="/demo/${esc(game.slug)}" data-nav aria-label="Abrir demonstração ${esc(game.title)}">
        <div class="cover-frame">
          <img class="cover-img" src="${esc(game.cover)}" srcset="${esc(game.srcSet)}" sizes="(max-width:767px) 45vw, 18vw" width="${game.width}" height="${game.height}" loading="${eager ? "eager" : "lazy"}" decoding="async" alt="${game.embeddedTitle ? esc(game.title) : ""}" />
        </div>
        ${game.embeddedTitle ? `<span class="sr-only">${esc(game.title)}</span>` : `<div class="card-caption"><p class="card-title">${esc(game.title)}</p></div>`}
      </a>
    </article>`;
}

function renderCategoriesBar() {
  const cats = state.catalog?.categories || [];
  return `<div class="cat-bar" role="group" aria-label="Categorias">${cats
    .map((c) => `<button class="chip" type="button" data-action="category" data-category="${esc(c.id)}" aria-pressed="${state.category === c.id}">${icon(CAT_ICONS[c.id] || "grid", 18)}<span>${esc(c.label)}</span></button>`)
    .join("")}</div>`;
}

export function renderHome() {
  const featured = (state.catalog?.games || [])
    .filter((g) => g.featured)
    .sort((a, b) => a.featuredRank - b.featuredRank)
    .slice(0, 6);
  const catalogList = filteredGames();
  return `
    ${state.mobileSearchOpen ? renderMobileSearchBox() : ""}
    <div class="hero-group">
      <section class="hero-card" aria-labelledby="hero-h1">
        <picture class="hero-picture">
          <source media="(min-width: 768px)" srcset="/art/editorial/home/hero-desktop-1280.webp 1280w, /art/editorial/home/hero-desktop-2560.webp 2560w" sizes="(min-width: 1280px) 1280px, 95vw" />
          <img class="hero-img" src="/art/editorial/home/hero-mobile-768.webp" srcset="/art/editorial/home/hero-mobile-390.webp 390w, /art/editorial/home/hero-mobile-768.webp 768w, /art/editorial/home/hero-mobile-1080.webp 1080w" sizes="95vw" alt="Guardiões no Templo Esmeralda Bet" fetchpriority="high" />
        </picture>
        <div class="hero-scrim">
          <h1 id="hero-h1" class="hero-title">Bem-vindo à Esmeralda Bet</h1>
          <p class="hero-sub">Conheça a biblioteca de demonstrações em ambiente privado.</p>
          <div class="hero-actions"><a class="btn btn-primary" href="/games" data-nav>Explorar jogos</a></div>
        </div>
      </section>
      <div class="homolog-strip" role="note">
        <span class="homolog-dot" aria-hidden="true"></span>
        <span>Homologação privada • sem dinheiro real · créditos sintéticos FCRED</span>
      </div>
    </div>
    ${renderCategoriesBar()}
    <section aria-labelledby="featured-heading">
      <div class="section-head">
        <h2 id="featured-heading" class="section-title">Jogos em destaque</h2>
        <a class="section-link" href="/games?category=destaques" data-nav><span>Ver todos</span>${icon("chevronRight", 16)}</a>
      </div>
      <div class="grid-featured">${featured.map((g, i) => renderCard(g, i < 6)).join("")}</div>
    </section>
    ${renderCatalogSection(catalogList, false)}`;
}

function renderMobileSearchBox() {
  return `
    <div class="panel" style="padding:12px">
      <div class="search-wrap" style="max-width:none">
        ${icon("search", 18)}
        <label class="sr-only" for="mobile-search-input">Buscar jogos</label>
        <input id="mobile-search-input" class="input-field" type="search" data-action="search-input" placeholder="Buscar por nome ou categoria..." value="${esc(state.query)}" />
        ${state.query ? `<button class="icon-btn search-clear" type="button" data-action="clear-search" aria-label="Limpar busca">${icon("close", 16)}</button>` : ""}
      </div>
    </div>`;
}

function renderCatalogSection(list, paginated = true) {
  const slice = paginated ? list.slice(0, state.page * state.pageSize) : list;
  return `
    <section aria-labelledby="catalog-heading">
      <div class="section-head">
        <h2 id="catalog-heading" class="section-title">Todos os jogos</h2>
        <span class="homolog-strip">${list.length} títulos</span>
      </div>
      <div class="toolbar">
        <div class="search-wrap">
          ${icon("search", 18)}
          <label class="sr-only" for="catalog-search-input">Buscar no catálogo</label>
          <input id="catalog-search-input" class="input-field" type="search" data-action="search-input" placeholder="Buscar jogos" value="${esc(state.query)}" />
          ${state.query ? `<button class="icon-btn search-clear" type="button" data-action="clear-search" aria-label="Limpar busca">${icon("close", 16)}</button>` : ""}
        </div>
        <div class="header-left">
          <label class="sr-only" for="catalog-sort">Ordenar</label>
          <select id="catalog-sort" class="select-field" data-action="sort">
            <option value="title_asc" ${state.sort === "title_asc" ? "selected" : ""}>Nome A–Z</option>
            <option value="recent_desc" ${state.sort === "recent_desc" ? "selected" : ""}>Mais recentes</option>
          </select>
          ${state.query || state.category !== "todos" ? `<button class="btn" type="button" data-action="clear-filters">Limpar</button>` : ""}
        </div>
      </div>
      <p class="live-status" aria-live="polite">${esc(state.statusMsg)}</p>
      ${
        slice.length === 0
          ? `<div class="empty-box"><p>Nenhum título encontrado para os filtros atuais.</p><button class="btn btn-primary" type="button" data-action="clear-filters">Limpar busca e filtros</button></div>`
          : `<div class="grid-catalog">${slice.map((g) => renderCard(g, false)).join("")}</div>`
      }
      ${paginated && slice.length < list.length ? `<div style="margin-top:12px"><button class="btn" type="button" data-action="load-more">Carregar mais</button></div>` : ""}
    </section>`;
}

export function renderGamesPage() {
  const list = filteredGames();
  return `${renderCategoriesBar()}${renderCatalogSection(list, true)}`;
}

export function renderFavoritesPage() {
  const favGames = (state.catalog?.games || []).filter((g) => state.favorites.includes(g.slug));
  return `
    <section class="panel">
      <h1 class="hero-title" style="font-size:28px">Favoritos</h1>
      <p class="hero-sub">Sua coleção pessoal salva nesta sessão de homologação.</p>
      <p class="live-status" aria-live="polite">${esc(state.statusMsg)}</p>
      ${
        favGames.length === 0
          ? `<div class="empty-box"><p>Você ainda não salvou títulos nos favoritos.</p><a class="btn btn-primary" href="/games" data-nav>Explorar catálogo</a></div>`
          : `<div class="grid-catalog">${favGames.map((g) => renderCard(g, true)).join("")}</div>`
      }
    </section>`;
}

export function renderDemoPage(slug) {
  const game = (state.catalog?.games || []).find((g) => g.slug === slug);
  if (!game) {
    return `<section class="panel"><h1 class="section-title">Demonstração indisponível</h1><p class="hero-sub">Este título não está ativo no catálogo verificado (nenhum jogo conceitual é publicado sem rota implementada).</p><a class="btn btn-primary" href="/games" data-nav>Voltar aos jogos</a></section>`;
  }
  return `
    <section class="panel">
      <div class="section-head">
        <a class="btn" href="${esc(state.lastCatalogHref)}" data-nav data-action="back-to-catalog">${icon("arrowLeft", 18)}<span>Voltar ao catálogo</span></a>
        <span class="homolog-strip"><span class="homolog-dot" aria-hidden="true"></span><span>Homologação privada • sem dinheiro real</span></span>
      </div>
      <div class="account-shell">
        <div class="cover-frame" style="border-radius:12px;border:1px solid var(--border)">
          <img class="cover-img" style="object-fit:${game.embeddedTitle ? "contain" : "cover"}" src="${esc(game.cover)}" alt="${esc(game.title)}" />
        </div>
        <div class="panel" style="border:0;padding:4px 0">
          <h1 class="hero-title" style="font-size:32px">${esc(game.title)}</h1>
          <p class="hero-sub">${esc(game.subtitle)}</p>
          <p><strong>Origem:</strong> ${esc(game.sourceType)} · <strong>Categoria:</strong> ${esc(ROUTE_CAT_LABELS[game.category] || game.category)}</p>
          <p><strong>Rota canônica no Player:</strong> <code>${esc(game.playerRoute)}</code></p>
          ${game.specDigest ? `<p><strong>Digest CATALOG_V1:</strong> <code>${esc(game.specDigest.slice(0, 24))}…</code></p>` : ""}
          <p><strong>Auditoria visual:</strong> ${esc(game.correspondenceStatus)} — ${esc(game.provenanceNote)}</p>
          <div class="thumb-row" aria-label="Validação em miniatura">
            <div class="thumb-box"><img src="/art/catalog/${esc(game.slug)}/240.webp" width="100" height="125" alt="Miniatura 100px" /><small>100 px</small></div>
            <div class="thumb-box"><img src="/art/catalog/${esc(game.slug)}/240.webp" width="160" height="200" alt="Miniatura 160px" /><small>160 px</small></div>
          </div>
        </div>
      </div>
    </section>`;
}

export function renderArtAuditPage() {
  const blocked = state.catalog?.blockedConceptual || [];
  return `
    <section class="panel">
      <h1 class="section-title">Auditoria Artística e Proveniência (Missão 20A.1)</h1>
      <p class="hero-sub">Área restrita de revisão técnica. Títulos conceituais bloqueados não entram na Home nem em Todos os jogos.</p>
      ${blocked.map((b) => `
        <div class="account-shell">
          <div class="cover-frame" style="max-width:220px;border-radius:12px;border:1px solid var(--border)">
            <img class="cover-img" style="object-fit:contain" src="${esc(b.cover)}" alt="${esc(b.title)}" />
          </div>
          <div>
            <h2>${esc(b.title)} — ${esc(b.status)}</h2>
            <p>${esc(b.reason)}</p>
          </div>
        </div>`).join("")}
    </section>`;
}
