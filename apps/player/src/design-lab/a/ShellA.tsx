"use client";

// PROPOSTA A — COMPACT PRO: sidebar recolhível (232 ↔ 72px), header 56px com busca
// integrada; no mobile, header 52px + bottom nav de 5 itens + drawer complementar.
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronDown, ChevronRight, Gamepad2, Heart, House, LayoutGrid, Menu, PanelLeftClose, PanelLeftOpen, Search, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NobreFloatingDock } from "@/components/floating-dock/NobreFloatingDock";
import { MorphingSidebar } from "@/components/interaction-lab/MorphingSidebar";
import { SYNTHETIC_NOTIFICATIONS, SYNTHETIC_PROFILE, filterGames } from "../data";
import { NAV_ACCOUNT, NAV_CATEGORIES, NAV_EXPLORE, href, isActive, type LabNavItem } from "../shared/nav";
import { NotificationsList, SignOutButton } from "../shared/screens";
import { Cover, GameSheet, LabStrip, Toast } from "../shared/ui";
import { useLab } from "../state";
import { WalletHeader } from "@/components/layout/canonical/WalletHeader";
import { BRAND } from "@/config/brand";
import { initialsOf, useSessionActor } from "@/components/layout/canonical/session";
import {
  fetchAvatarMeta,
  fetchNotifications,
  PLAYER_SERVICES_KEYS,
} from "@/lib/account/player-services-client";

const UNREAD = SYNTHETIC_NOTIFICATIONS.filter((n) => n.unread).length;

function NavLink({ item, compact }: { item: LabNavItem; compact?: boolean }) {
  const { base, screen, activeCat: cat } = useLab();
  const active = isActive(item, screen, cat);
  const Icon = item.icon;
  return (
    <Link href={href(base, item.path)} className="pa-nav-link" aria-current={active ? "page" : undefined} title={compact ? item.label : undefined}>
      <Icon aria-hidden size={20} strokeWidth={1.75} />
      <span className="pa-nav-label">{item.label}</span>
    </Link>
  );
}

/** Menu mobile: folha inferior com perfil, atalhos em grade, categorias com capas e conta. */
function MobileMenu({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
  }, [onClose]);
  const { base, screen, canonical, activeCat: cat } = useLab();
  const actor = useSessionActor(canonical);
  const who = canonical
    ? actor ? { initials: initialsOf(actor.displayName), name: actor.displayName, email: actor.email } : null
    : { initials: SYNTHETIC_PROFILE.initials, name: SYNTHETIC_PROFILE.displayName, email: SYNTHETIC_PROFILE.email };
  const cats = NAV_CATEGORIES.map((c) => ({ ...c, games: filterGames(c.id as "slots").filter((g) => !g.embeddedTitle).slice(0, 2), n: filterGames(c.id as "slots").length }));
  const account = [...NAV_ACCOUNT.slice(0, 2), { id: "notificacoes", label: "Notificações", path: "notificacoes", icon: Bell }, NAV_ACCOUNT[2]];
  return (
    <div className="pa-msheet-root">
      <button type="button" className="lab-scrim" aria-label="Fechar menu" tabIndex={-1} onClick={onClose} />
      <div className="pa-msheet" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => { if ((e.target as Element).closest("a")) onClose(); }}>
        <span className="pa-msheet-handle" aria-hidden />
        <div className="pa-msheet-head">
          {who ? (
            <>
              <span className="lab-avatar pa-msheet-avatar" aria-hidden>{who.initials}</span>
              <span className="pa-msheet-who"><strong>{who.name}</strong><small>{who.email}</small></span>
            </>
          ) : (
            <span className="pa-msheet-who pa-msheet-guest">
              <Link href="/login" className="lab-btn lab-btn-primary">Entrar</Link>
              <Link href="/register" className="lab-btn lab-btn-quiet">Criar conta</Link>
            </span>
          )}
          <button type="button" className="lab-icon-btn" aria-label="Fechar menu" onClick={onClose} autoFocus><X aria-hidden size={22} strokeWidth={1.75} /></button>
        </div>
        <nav aria-label="Explorar" className="pa-msheet-tiles">
          {NAV_EXPLORE.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.id} href={href(base, item.path)} aria-current={isActive(item, screen, cat) ? "page" : undefined}>
                <Icon aria-hidden size={22} strokeWidth={1.75} /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <section aria-labelledby="pa-msheet-cats" className="pa-msheet-sec">
          <h2 id="pa-msheet-cats" className="pa-msheet-h">Categorias</h2>
          <ul className="pa-msheet-cats">
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={href(base, c.path)} aria-current={isActive(c, screen, cat) ? "page" : undefined}>
                  <span className="pa-msheet-cat-art" aria-hidden>{c.games.map((g) => <Cover key={g.id} game={g} sizes="56px" />)}</span>
                  <span className="pa-msheet-cat-t">{c.label}</span>
                  <small>{c.n} títulos</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="pa-msheet-acc" className="pa-msheet-sec">
          <h2 id="pa-msheet-acc" className="pa-msheet-h">Conta</h2>
          <ul className="pa-msheet-list">
            {account.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <Link href={href(base, item.path)}>
                    <Icon aria-hidden size={20} strokeWidth={1.75} /><span>{item.label}</span>
                    {item.id === "notificacoes" && UNREAD && !canonical ? <span className="pa-msheet-badge">{UNREAD}</span> : null}
                    <ChevronRight aria-hidden size={18} className="pa-msheet-chev" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        {who ? <SignOutButton className="lab-btn lab-btn-quiet pa-msheet-signout" /> : null}
      </div>
    </div>
  );
}

function NavTree({ compact }: { compact?: boolean }) {
  const [catsOpen, setCatsOpen] = useState(true);
  return (
    <nav aria-label="Navegação principal" className="pa-nav">
      <ul>
        {NAV_EXPLORE.slice(0, 2).map((i) => <li key={i.id}><NavLink item={i} compact={compact} /></li>)}
        <li>
          <button type="button" className="pa-nav-link pa-nav-group" aria-expanded={catsOpen} onClick={() => setCatsOpen((v) => !v)} title={compact ? "Categorias" : undefined}>
            <Gamepad2 aria-hidden size={20} strokeWidth={1.75} />
            <span className="pa-nav-label">Categorias</span>
            <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="pa-chev" />
          </button>
          <ul className="pa-subnav" hidden={!catsOpen && !compact}>
            {NAV_CATEGORIES.map((i) => <li key={i.id}><NavLink item={i} compact={compact} /></li>)}
          </ul>
        </li>
        {NAV_EXPLORE.slice(2).map((i) => <li key={i.id}><NavLink item={i} compact={compact} /></li>)}
      </ul>
      <ul className="pa-nav-sep">
        {NAV_ACCOUNT.map((i) => <li key={i.id}><NavLink item={i} compact={compact} /></li>)}
      </ul>
    </nav>
  );
}

function HeaderSearch({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const { openGame } = useLab();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = q.trim() ? filterGames("todos", q).slice(0, 6) : [];
  return (
    <div className="pa-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search aria-hidden size={18} strokeWidth={1.75} />
      <input
        type="search"
        aria-label="Buscar jogos"
        placeholder="Buscar jogos"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        role="combobox"
        aria-expanded={open && !!q.trim()}
        aria-controls="pa-search-results"
        aria-autocomplete="list"
      />
      {open && q.trim() ? (
        <div className="pa-search-pop" id="pa-search-results" role="listbox" aria-label="Resultados">
          {results.length ? results.map((g) => (
            <button key={g.id} type="button" role="option" aria-selected={false} className="pa-search-item" onClick={() => { openGame(g); setOpen(false); onDone?.(); }}>
              <Cover game={g} sizes="40px" className="pa-search-thumb" />
              <span><strong>{g.title}</strong><small>{g.categoryLabel}</small></span>
            </button>
          )) : <p className="pa-search-empty">Nenhum jogo encontrado para “{q}”.</p>}
        </div>
      ) : null}
    </div>
  );
}

function Popover({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="pa-pop" id={id} role="dialog" aria-label={label}>{children}</div>;
}

function HeaderActions() {
  const { overlay, toggleOverlay, base, canonical } = useLab();
  const actor = useSessionActor(canonical);
  const authedId = canonical && actor ? actor.id : null;
  const ref = useRef<HTMLDivElement>(null);
  const { setOverlay } = useLab();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const avatarMetaQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.avatarMeta(authedId),
    queryFn: fetchAvatarMeta,
    enabled: Boolean(authedId),
    staleTime: 30_000,
    retry: false,
  });

  const notifBadgeQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.notificationBadge(authedId),
    queryFn: () => fetchNotifications({ page: 1, pageSize: 1 }),
    enabled: Boolean(authedId),
    staleTime: 20_000,
    retry: false,
  });

  useEffect(() => {
    if (overlay !== "notifications" && overlay !== "profile") return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOverlay(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [overlay, setOverlay]);
  if (canonical && actor === null) {
    return (
      <div className="pa-actions">
        <Link href="/login" className="lab-btn lab-btn-quiet pa-auth-cta">Entrar</Link>
        <Link href="/register" className="lab-btn lab-btn-primary pa-auth-cta pa-hide-xs">Criar conta</Link>
      </div>
    );
  }
  if (canonical && actor === undefined) return <div className="pa-actions" aria-busy="true" />;
  const who = canonical && actor
    ? { initials: initialsOf(actor.displayName), name: actor.displayName, note: actor.email }
    : { initials: SYNTHETIC_PROFILE.initials, name: SYNTHETIC_PROFILE.displayName, note: "Sessão de demonstração" };
  const candidateAvatarSrc =
    canonical && avatarMetaQuery.data?.avatar?.hasAvatar
      ? `/api/pam/avatar?v=${avatarMetaQuery.data.avatar.version}`
      : null;
  const avatarSrc = candidateAvatarSrc && failedSrc !== candidateAvatarSrc ? candidateAvatarSrc : null;
  const realUnread = canonical ? (notifBadgeQuery.data?.unreadCount ?? 0) : UNREAD;
  return (
    <div className="pa-actions" ref={ref}>
      {canonical ? <WalletHeader /> : null}
      {canonical ? (
        <Link
          href={href(base, "notificacoes")}
          className="lab-icon-btn pa-badge-host pa-hide-sm"
          aria-label={realUnread > 0 ? `Notificações, ${realUnread} não lidas` : "Notificações"}
        >
          <Bell aria-hidden size={20} strokeWidth={1.75} />
          {realUnread > 0 ? <span className="pa-badge" aria-hidden>{realUnread > 99 ? "99+" : realUnread}</span> : null}
        </Link>
      ) : (
      <button type="button" className="lab-icon-btn pa-badge-host" aria-label={`Notificações, ${UNREAD} não lidas`} aria-expanded={overlay === "notifications"} aria-controls="pa-notif" onClick={() => toggleOverlay("notifications")}>
        <Bell aria-hidden size={20} strokeWidth={1.75} />
        <span className="pa-badge" aria-hidden>{UNREAD}</span>
      </button>
      )}
      <button type="button" className="pa-avatar-btn" aria-expanded={overlay === "profile"} aria-controls="pa-profile" onClick={() => toggleOverlay("profile")}>
        <span className="lab-avatar">
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarSrc} alt="" className="h-full w-full rounded-full object-cover" onError={() => setFailedSrc(avatarSrc)} />
          ) : (
            who.initials
          )}
        </span>
        <span className="sr-only"> — menu do perfil</span>
        <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="pa-hide-sm" />
      </button>
      {overlay === "notifications" ? (
        <Popover id="pa-notif" label="Notificações">
          <NotificationsList compact />
          <Link className="pa-pop-foot" href={href(base, "notificacoes")}>Ver todas as notificações</Link>
        </Popover>
      ) : null}
      {overlay === "profile" ? (
        <Popover id="pa-profile" label="Perfil">
          <div className="pa-pop-profile">
            <span className="lab-avatar" aria-hidden>
              {avatarSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarSrc} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                who.initials
              )}
            </span>
            <div><strong>{who.name}</strong><small>{who.note}</small></div>
          </div>
          <ul className="pa-pop-menu">
            {NAV_ACCOUNT.map((i) => <li key={i.id}><Link href={href(base, i.path)}><i.icon aria-hidden size={18} strokeWidth={1.75} /> {i.label}</Link></li>)}
            {canonical ? null : <li><Link href={href(base, "acesso")}><User aria-hidden size={18} strokeWidth={1.75} /> Tela de login</Link></li>}
          </ul>
          <SignOutButton className="pa-pop-signout" />
        </Popover>
      ) : null}
    </div>
  );
}

function BottomNav() {
  const router = useRouter();
  const { base, screen, overlay, toggleOverlay, setOverlay } = useLab();

  const activeId =
    overlay === "search"
      ? "search"
      : screen === ""
        ? "home"
        : screen === "catalogo"
          ? "catalog"
          : screen === "suporte"
            ? "support"
            : screen === "conta"
              ? "account"
              : "home";

  const handleSelect = (id: string, targetHref: string) => {
    if (id === "search") {
      toggleOverlay("search");
      return;
    }
    setOverlay(null);
    if (id === "home") {
      router.push(href(base, ""));
    } else if (id === "catalog") {
      router.push(href(base, "catalogo"));
    } else if (id === "support") {
      router.push(href(base, "suporte"));
    } else if (id === "account") {
      router.push(href(base, "conta"));
    } else if (id === "favorites") {
      router.push(href(base, "favoritos"));
    } else if (id === "recent") {
      router.push(href(base, "recentes"));
    } else if (id === "logout") {
      router.push(href(base, "conta"));
    } else {
      router.push(targetHref);
    }
  };

  return (
    <div className="pa-bottom-dock" data-testid="nobre-official-floating-dock">
      <NobreFloatingDock
        variant="nobre-hybrid"
        theme="dark"
        activeId={activeId}
        onSelect={handleSelect}
        showMoreButton
        showTooltips
        ariaLabel="Navegação inferior NobreBet"
      />
    </div>
  );
}

export function ShellA({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { collapsed, setCollapsed, overlay, setOverlay, base, screen, toggleOverlay, canonical } = useLab();
  const bare = screen === "acesso";

  const sidebarActiveId =
    pathname.startsWith("/account/security")
      ? "security"
      : pathname.startsWith("/account/preferences")
        ? "settings"
        : pathname.startsWith("/account/support")
          ? "support"
          : screen === ""
            ? "home"
            : screen === "catalogo"
              ? "catalog"
              : screen === "favoritos"
                ? "favorites"
                : screen === "recentes"
                  ? "recent"
                  : screen === "suporte"
                    ? "support"
                    : screen === "conta" || pathname.startsWith("/account")
                      ? "account"
                      : "home";

  const handleSidebarSelect = (id: string) => {
    if (id === "home") router.push(href(base, ""));
    else if (id === "catalog") router.push(href(base, "catalogo"));
    else if (id === "favorites") router.push(href(base, "favoritos"));
    else if (id === "recent") router.push(href(base, "recentes"));
    else if (id === "account") router.push(href(base, "conta"));
    else if (id === "security") router.push("/account/security");
    else if (id === "settings") router.push("/account/preferences");
    else if (id === "support") router.push(href(base, "suporte"));
  };
  useEffect(() => {
    if (overlay !== "search") return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOverlay(null); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
  }, [overlay, setOverlay]);
  return (
    <div className={canonical ? "lab-root pa pa-canon" : "lab-root pa"} data-collapsed={collapsed ? "true" : "false"}>
      <a className="pa-skip" href="#conteudo">Pular para o conteúdo</a>
      <LabStrip />
      {bare ? children : (
        <div className="pa-frame">
          <div className="pa-side pa-side-morph">
            <MorphingSidebar
              variant="glow"
              theme="dark"
              embedded
              collapsed={collapsed}
              onCollapsedChange={setCollapsed}
              activeId={sidebarActiveId}
              onSelect={handleSidebarSelect}
              onSelectSubcategory={(subHref) => router.push(subHref)}
              persistKey="nb-official-sidebar"
              label="Menu lateral NobreBet"
            />
          </div>
          <div className="pa-main-col">
            <header className="pa-header">
              <button type="button" className="lab-icon-btn pa-mobile-only" aria-label="Abrir menu" aria-expanded={overlay === "drawer"} onClick={() => toggleOverlay("drawer")}>
                <Menu aria-hidden size={22} strokeWidth={1.75} />
              </button>
              <Link href={href(base, "")} className="pa-logo pa-mobile-only" aria-label={`${BRAND.name} — início`}>
                <img src={BRAND.assets.logoNav} alt="" width={141} height={30} className="pa-logo-m-full" />
                <img src={BRAND.assets.symbolNav} alt="" width={36} height={36} className="pa-logo-m-sym" />
              </Link>
              <div className="pa-desktop-only pa-search-wrap"><HeaderSearch /></div>
              <HeaderActions />
            </header>
            <main id="conteudo" className="pa-main" tabIndex={-1}>{children}</main>
          </div>
          <BottomNav />
          {overlay === "drawer" ? <MobileMenu onClose={() => setOverlay(null)} /> : null}
          {overlay === "search" ? (
            <div className="pa-msearch" role="dialog" aria-modal="true" aria-label="Buscar jogos">
              <div className="pa-msearch-bar">
                <HeaderSearch autoFocus onDone={() => setOverlay(null)} />
                <button type="button" className="lab-btn lab-btn-quiet" onClick={() => setOverlay(null)}>Cancelar</button>
              </div>
            </div>
          ) : null}
        </div>
      )}
      <GameSheet />
      <Toast />
    </div>
  );
}
