"use client";

// PROPOSTA A — COMPACT PRO: sidebar recolhível (232 ↔ 72px), header 56px com busca
// integrada; no mobile, header 52px + bottom nav de 5 itens + drawer complementar.
import { Bell, ChevronDown, Gamepad2, Heart, House, LayoutGrid, Menu, PanelLeftClose, PanelLeftOpen, Search, User, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SYNTHETIC_NOTIFICATIONS, SYNTHETIC_PROFILE, filterGames } from "../data";
import { NAV_ACCOUNT, NAV_CATEGORIES, NAV_EXPLORE, href, isActive, type LabNavItem } from "../shared/nav";
import { NotificationsList, SignOutButton } from "../shared/screens";
import { Cover, GameSheet, LabStrip, Toast } from "../shared/ui";
import { useLab } from "../state";

const UNREAD = SYNTHETIC_NOTIFICATIONS.filter((n) => n.unread).length;

function NavLink({ item, compact }: { item: LabNavItem; compact?: boolean }) {
  const { base, screen } = useLab();
  const cat = useSearchParams().get("cat");
  const active = isActive(item, screen, cat);
  const Icon = item.icon;
  return (
    <Link href={href(base, item.path)} className="pa-nav-link" aria-current={active ? "page" : undefined} title={compact ? item.label : undefined}>
      <Icon aria-hidden size={20} strokeWidth={1.75} />
      <span className="pa-nav-label">{item.label}</span>
    </Link>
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
  const { overlay, toggleOverlay, base } = useLab();
  const ref = useRef<HTMLDivElement>(null);
  const { setOverlay } = useLab();
  useEffect(() => {
    if (overlay !== "notifications" && overlay !== "profile") return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOverlay(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [overlay, setOverlay]);
  return (
    <div className="pa-actions" ref={ref}>
      <button type="button" className="lab-icon-btn pa-badge-host" aria-label={`Notificações, ${UNREAD} não lidas`} aria-expanded={overlay === "notifications"} aria-controls="pa-notif" onClick={() => toggleOverlay("notifications")}>
        <Bell aria-hidden size={20} strokeWidth={1.75} />
        <span className="pa-badge" aria-hidden>{UNREAD}</span>
      </button>
      <button type="button" className="pa-avatar-btn" aria-label="Menu do perfil" aria-expanded={overlay === "profile"} aria-controls="pa-profile" onClick={() => toggleOverlay("profile")}>
        <span className="lab-avatar" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
        <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="pa-hide-sm" />
      </button>
      {overlay === "notifications" ? (
        <Popover id="pa-notif" label="Notificações">
          <NotificationsList compact />
          <Link className="pa-pop-foot" href={`${base}/notificacoes`}>Ver todas as notificações</Link>
        </Popover>
      ) : null}
      {overlay === "profile" ? (
        <Popover id="pa-profile" label="Perfil">
          <div className="pa-pop-profile">
            <span className="lab-avatar" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
            <div><strong>{SYNTHETIC_PROFILE.displayName}</strong><small>Sessão de demonstração</small></div>
          </div>
          <ul className="pa-pop-menu">
            {NAV_ACCOUNT.map((i) => <li key={i.id}><Link href={href(base, i.path)}><i.icon aria-hidden size={18} strokeWidth={1.75} /> {i.label}</Link></li>)}
            <li><Link href={`${base}/acesso`}><User aria-hidden size={18} strokeWidth={1.75} /> Tela de login</Link></li>
          </ul>
          <SignOutButton className="pa-pop-signout" />
        </Popover>
      ) : null}
    </div>
  );
}

const BOTTOM = [
  { id: "inicio", label: "Início", path: "", icon: House },
  { id: "catalogo", label: "Catálogo", path: "catalogo", icon: LayoutGrid },
  { id: "buscar", label: "Buscar", path: null, icon: Search },
  { id: "favoritos", label: "Favoritos", path: "favoritos", icon: Heart },
  { id: "menu", label: "Menu", path: null, icon: Menu },
] as const;

function BottomNav() {
  const { base, screen, overlay, toggleOverlay } = useLab();
  return (
    <nav className="pa-bottom" aria-label="Navegação inferior">
      {BOTTOM.map((b) => {
        const Icon = b.icon;
        if (b.path === null) {
          const o = b.id === "buscar" ? "search" : "drawer";
          return (
            <button key={b.id} type="button" className="pa-bottom-item" aria-expanded={overlay === o} onClick={() => toggleOverlay(o)}>
              <Icon aria-hidden size={22} strokeWidth={1.75} /><span>{b.label}</span>
            </button>
          );
        }
        const active = screen === b.path;
        return (
          <Link key={b.id} href={href(base, b.path)} className="pa-bottom-item" aria-current={active ? "page" : undefined}>
            <Icon aria-hidden size={22} strokeWidth={1.75} /><span>{b.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function ShellA({ children }: { children: ReactNode }) {
  const { collapsed, setCollapsed, overlay, setOverlay, base, screen, toggleOverlay } = useLab();
  const bare = screen === "acesso";
  return (
    <div className="lab-root pa" data-collapsed={collapsed ? "true" : "false"}>
      <a className="pa-skip" href="#conteudo">Pular para o conteúdo</a>
      <LabStrip />
      {bare ? children : (
        <div className="pa-frame">
          <aside className="pa-side" aria-label="Menu lateral">
            <div className="pa-side-top">
              <Link href={base} className="pa-logo" aria-label="Esmeralda Bet — início">
                <img src="/brand/logo_simbolo.svg" alt="" width={32} height={32} />
                <img src="/brand/logo_principal.svg" alt="" width={150} height={32} className="pa-logo-word" />
              </Link>
            </div>
            <NavTree compact={collapsed} />
            <button type="button" className="pa-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} aria-expanded={!collapsed}>
              {collapsed ? <PanelLeftOpen aria-hidden size={20} strokeWidth={1.75} /> : <PanelLeftClose aria-hidden size={20} strokeWidth={1.75} />}
              <span className="pa-nav-label">Recolher menu</span>
            </button>
          </aside>
          <div className="pa-main-col">
            <header className="pa-header">
              <button type="button" className="lab-icon-btn pa-mobile-only" aria-label="Abrir menu" aria-expanded={overlay === "drawer"} onClick={() => toggleOverlay("drawer")}>
                <Menu aria-hidden size={22} strokeWidth={1.75} />
              </button>
              <Link href={base} className="pa-logo pa-mobile-only" aria-label="Esmeralda Bet — início">
                <img src="/brand/logo_principal.svg" alt="" width={140} height={30} />
              </Link>
              <div className="pa-desktop-only pa-search-wrap"><HeaderSearch /></div>
              <HeaderActions />
            </header>
            <main id="conteudo" className="pa-main" tabIndex={-1}>{children}</main>
          </div>
          <BottomNav />
          {overlay === "drawer" ? (
            <div className="pa-drawer-root">
              <button type="button" className="lab-scrim" aria-label="Fechar menu" tabIndex={-1} onClick={() => setOverlay(null)} />
              <div className="pa-drawer" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => { if ((e.target as Element).closest("a")) setOverlay(null); }}>
                <div className="pa-drawer-head">
                  <img src="/brand/logo_principal.svg" alt="Esmeralda Bet" width={150} height={32} />
                  <button type="button" className="lab-icon-btn" aria-label="Fechar menu" data-autofocus onClick={() => setOverlay(null)} autoFocus><X aria-hidden size={22} strokeWidth={1.75} /></button>
                </div>
                <NavTree />
                <SignOutButton className="pa-nav-link pa-drawer-signout" />
              </div>
            </div>
          ) : null}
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
