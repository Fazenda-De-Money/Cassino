"use client";

// PROPOSTA C — MODERN DARK: barra superior com controle segmentado (indicador deslizante),
// paleta de busca (Ctrl/⌘+K), notificações em painel lateral; mobile com barra flutuante.
import { Bell, Clock, Heart, House, LayoutGrid, Search, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { SYNTHETIC_NOTIFICATIONS, SYNTHETIC_PROFILE, filterGames } from "../data";
import { NAV_ACCOUNT, href } from "../shared/nav";
import { NotificationsList, SignOutButton } from "../shared/screens";
import { Cover, Dialog, GameSheet, LabStrip, Toast } from "../shared/ui";
import { useLab } from "../state";

const UNREAD = SYNTHETIC_NOTIFICATIONS.filter((n) => n.unread).length;
const SEGMENTS = [
  { id: "inicio", label: "Início", path: "", icon: House },
  { id: "catalogo", label: "Catálogo", path: "catalogo", icon: LayoutGrid },
  { id: "favoritos", label: "Favoritos", path: "favoritos", icon: Heart },
  { id: "recentes", label: "Recentes", path: "recentes", icon: Clock },
] as const;

function Segmented() {
  const { base, screen } = useLab();
  const wrap = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setInd(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [screen]);
  return (
    <nav className="pc-seg" aria-label="Navegação principal" ref={wrap}>
      {ind ? <span className="pc-seg-ind" style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} aria-hidden /> : null}
      {SEGMENTS.map((s) => (
        <Link key={s.id} href={href(base, s.path)} aria-current={screen === s.path ? "page" : undefined}>{s.label}</Link>
      ))}
    </nav>
  );
}

function Palette() {
  const { overlay, setOverlay, openGame, base } = useLab();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const games = filterGames("todos", q).slice(0, 7);
  const pages = [
    { label: "Ir para Catálogo", path: "catalogo" },
    { label: "Ir para Minha conta", path: "conta" },
    { label: "Ir para Suporte", path: "suporte" },
  ].filter((p) => !q || p.label.toLowerCase().includes(q.toLowerCase()));
  const total = games.length + pages.length;
  const run = (idx: number) => {
    if (idx < games.length) openGame(games[idx]);
    else router.push(href(base, pages[idx - games.length].path));
    setOverlay(null);
  };
  return (
    <Dialog open={overlay === "search"} onClose={() => setOverlay(null)} label="Buscar" className="pc-palette">
      <div className="pc-palette-field">
        <Search aria-hidden size={20} strokeWidth={2} />
        <input
          data-autofocus
          type="search"
          value={q}
          placeholder="Buscar jogos ou páginas"
          aria-label="Buscar jogos ou páginas"
          role="combobox"
          aria-expanded="true"
          aria-controls="pc-palette-list"
          aria-activedescendant={total ? `pc-opt-${i}` : undefined}
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((v) => (v + 1) % Math.max(total, 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((v) => (v - 1 + total) % Math.max(total, 1)); }
            if (e.key === "Enter" && total) { e.preventDefault(); run(i); }
          }}
        />
        <button type="button" className="lab-icon-btn" aria-label="Fechar busca" onClick={() => setOverlay(null)}><X aria-hidden size={20} strokeWidth={2} /></button>
      </div>
      <ul id="pc-palette-list" role="listbox" aria-label="Resultados" className="pc-palette-list">
        {games.length ? <li className="pc-palette-group" role="presentation">Jogos</li> : null}
        {games.map((g, idx) => (
          <li key={g.id} id={`pc-opt-${idx}`} role="option" aria-selected={i === idx} className="pc-palette-opt" onMouseEnter={() => setI(idx)} onClick={() => run(idx)}>
            <Cover game={g} sizes="36px" className="pc-palette-thumb" />
            <span>{g.title}</span><small>{g.categoryLabel}</small>
          </li>
        ))}
        {pages.length ? <li className="pc-palette-group" role="presentation">Páginas</li> : null}
        {pages.map((p, k) => {
          const idx = games.length + k;
          return <li key={p.path} id={`pc-opt-${idx}`} role="option" aria-selected={i === idx} className="pc-palette-opt" onMouseEnter={() => setI(idx)} onClick={() => run(idx)}><span>{p.label}</span></li>;
        })}
        {!total ? <li className="pc-palette-empty" role="presentation">Nada encontrado para “{q}”.</li> : null}
      </ul>
      <p className="pc-palette-hint" aria-hidden>↑ ↓ para navegar · Enter para abrir · Esc para fechar</p>
    </Dialog>
  );
}

function SidePanel({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="pc-panel-root">
      <button type="button" className="lab-scrim" aria-label="Fechar" tabIndex={-1} onClick={onClose} />
      <aside className="pc-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="pc-panel-head"><h2>{title}</h2><button type="button" className="lab-icon-btn" aria-label="Fechar" onClick={onClose} autoFocus><X aria-hidden size={20} strokeWidth={2} /></button></div>
        {children}
      </aside>
    </div>
  );
}

const DOCK = [
  { id: "inicio", label: "Início", path: "", icon: House },
  { id: "catalogo", label: "Catálogo", path: "catalogo", icon: LayoutGrid },
  { id: "favoritos", label: "Favoritos", path: "favoritos", icon: Heart },
  { id: "conta", label: "Conta", path: "conta", icon: User },
] as const;

export function ShellC({ children }: { children: ReactNode }) {
  const { base, screen, overlay, setOverlay, toggleOverlay } = useLab();
  const bare = screen === "acesso";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); toggleOverlay("search"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleOverlay]);
  return (
    <div className="lab-root pc">
      <LabStrip />
      {bare ? children : (
        <>
          <header className="pc-top">
            <Link href={base} className="pc-logo" aria-label="Esmeralda Bet — início">
              <img src="/brand/logo_simbolo.svg" alt="" width={32} height={32} />
              <span>Esmeralda Bet</span>
            </Link>
            <Segmented />
            <div className="pc-top-actions">
              <button type="button" className="pc-search-trigger" onClick={() => toggleOverlay("search")} aria-label="Buscar (Ctrl+K)">
                <Search aria-hidden size={18} strokeWidth={2} /><span className="pc-hide-sm">Buscar</span><kbd className="pc-hide-sm">Ctrl K</kbd>
              </button>
              <button type="button" className="lab-icon-btn pc-bell" aria-label={`Notificações, ${UNREAD} não lidas`} aria-expanded={overlay === "notifications"} onClick={() => toggleOverlay("notifications")}>
                <Bell aria-hidden size={20} strokeWidth={2} /><span className="pc-count" aria-hidden>{UNREAD}</span>
              </button>
              <button type="button" className="pc-avatar pc-hide-sm" aria-label="Menu do perfil" aria-expanded={overlay === "profile"} onClick={() => toggleOverlay("profile")}>
                <span className="lab-avatar" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
              </button>
            </div>
          </header>
          <main id="conteudo" className="pc-main">{children}</main>
          <nav className="pc-dock" aria-label="Navegação inferior">
            {DOCK.map((d) => (
              <Link key={d.id} href={href(base, d.path)} aria-current={screen === d.path ? "page" : undefined}>
                <d.icon aria-hidden size={22} strokeWidth={2} /><span>{d.label}</span>
              </Link>
            ))}
          </nav>
          {overlay === "search" ? <Palette /> : null}
          <SidePanel open={overlay === "notifications"} title="Notificações" onClose={() => setOverlay(null)}>
            <NotificationsList />
            <Link className="pc-panel-link" href={`${base}/notificacoes`} onClick={() => setOverlay(null)}>Abrir página de notificações</Link>
          </SidePanel>
          <SidePanel open={overlay === "profile"} title="Perfil" onClose={() => setOverlay(null)}>
            <div className="pc-prof">
              <span className="lab-avatar lab-avatar-lg" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
              <div><p className="pc-prof-name">{SYNTHETIC_PROFILE.displayName}</p><p className="pc-prof-sub">Sessão de demonstração</p></div>
            </div>
            <ul className="pc-prof-links">
              {NAV_ACCOUNT.map((i) => <li key={i.id}><Link href={href(base, i.path)} onClick={() => setOverlay(null)}><i.icon aria-hidden size={20} strokeWidth={2} />{i.label}</Link></li>)}
              <li><Link href={`${base}/acesso`} onClick={() => setOverlay(null)}><User aria-hidden size={20} strokeWidth={2} />Tela de login</Link></li>
            </ul>
            <SignOutButton className="pc-prof-out" />
          </SidePanel>
        </>
      )}
      <GameSheet />
      <Toast />
    </div>
  );
}
