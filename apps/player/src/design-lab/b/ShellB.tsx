"use client";

// PROPOSTA B — EDITORIAL PREMIUM: header horizontal com navegação textual central,
// busca que se expande em faixa abaixo do header; mobile com barra inferior de 4 itens
// e "Perfil" abrindo uma folha (sheet) com conta, configurações e suporte.
import { Bell, Heart, House, LayoutGrid, LogIn, Search, User, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SYNTHETIC_NOTIFICATIONS, SYNTHETIC_PROFILE, filterGames } from "../data";
import { NAV_ACCOUNT, NAV_EXPLORE, href } from "../shared/nav";
import { NotificationsList, SignOutButton } from "../shared/screens";
import { Dialog, GameCard, GameSheet, LabStrip, Toast } from "../shared/ui";
import { useLab } from "../state";

const UNREAD = SYNTHETIC_NOTIFICATIONS.filter((n) => n.unread).length;
const TOP = [
  { id: "inicio", label: "Início", path: "" },
  { id: "catalogo", label: "Coleções", path: "catalogo" },
  { id: "favoritos", label: "Favoritos", path: "favoritos" },
  { id: "recentes", label: "Recentes", path: "recentes" },
];

function TopNav() {
  const { base, screen } = useLab();
  return (
    <nav className="pb-topnav" aria-label="Navegação principal">
      {TOP.map((t) => (
        <Link key={t.id} href={href(base, t.path)} aria-current={screen === t.path ? "page" : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}

function SearchBand() {
  const { setOverlay } = useLab();
  const [q, setQ] = useState("");
  const results = q.trim() ? filterGames("todos", q) : [];
  return (
    <div className="pb-searchband" role="dialog" aria-label="Buscar jogos">
      <div className="pb-searchband-inner">
        <div className="pb-searchfield">
          <Search aria-hidden size={22} strokeWidth={1.5} />
          <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título ou formato" aria-label="Buscar jogos" />
          <button type="button" className="lab-icon-btn" aria-label="Fechar busca" onClick={() => setOverlay(null)}><X aria-hidden size={22} strokeWidth={1.5} /></button>
        </div>
        {q.trim() ? (
          <div aria-live="polite">
            <p className="pb-search-count">{results.length ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"}` : `Nada encontrado para “${q}”. Tente “roleta” ou “jade”.`}</p>
            {results.length ? <ul className="pb-search-grid">{results.slice(0, 6).map((g) => <li key={g.id}><GameCard game={g} sizes="140px" /></li>)}</ul> : null}
          </div>
        ) : (
          <p className="pb-search-count">Sugestões: Lebre de Jade, Roleta Europeia, Mines Esmeralda</p>
        )}
      </div>
    </div>
  );
}

function ProfileMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { base } = useLab();
  return (
    <>
      <div className="pb-profile-head">
        <span className="lab-avatar lab-avatar-lg" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
        <div><p className="pb-profile-name">{SYNTHETIC_PROFILE.displayName}</p><p className="pb-profile-sub">Sessão de demonstração · membro desde {SYNTHETIC_PROFILE.memberSince}</p></div>
      </div>
      <ul className="pb-profile-links">
        {[...NAV_ACCOUNT, NAV_EXPLORE[3]].map((i) => (
          <li key={i.id}><Link href={href(base, i.path)} onClick={onNavigate}><i.icon aria-hidden size={20} strokeWidth={1.5} /> {i.label}</Link></li>
        ))}
        <li><Link href={`${base}/notificacoes`} onClick={onNavigate}><Bell aria-hidden size={20} strokeWidth={1.5} /> Notificações</Link></li>
        <li><Link href={`${base}/acesso`} onClick={onNavigate}><LogIn aria-hidden size={20} strokeWidth={1.5} /> Tela de login</Link></li>
      </ul>
      <SignOutButton className="pb-signout" />
    </>
  );
}

function Actions() {
  const { overlay, toggleOverlay, setOverlay, base } = useLab();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (overlay !== "notifications" && overlay !== "profile") return;
    const close = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!ref.current?.contains(t) && !t.closest?.(".pb-profile-sheet")) setOverlay(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [overlay, setOverlay]);
  return (
    <div className="pb-actions" ref={ref}>
      <button type="button" className="lab-icon-btn" aria-label="Buscar" aria-expanded={overlay === "search"} onClick={() => toggleOverlay("search")}><Search aria-hidden size={21} strokeWidth={1.5} /></button>
      <button type="button" className="lab-icon-btn pb-bell" aria-label={`Notificações, ${UNREAD} não lidas`} aria-expanded={overlay === "notifications"} onClick={() => toggleOverlay("notifications")}>
        <Bell aria-hidden size={21} strokeWidth={1.5} /><span className="pb-dot" aria-hidden />
      </button>
      <button type="button" className="pb-avatar pb-desktop" aria-label="Menu do perfil" aria-expanded={overlay === "profile"} onClick={() => toggleOverlay("profile")}>
        <span className="lab-avatar" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
      </button>
      {overlay === "notifications" ? (
        <div className="pb-pop" role="dialog" aria-label="Notificações">
          <p className="pb-pop-title">Notificações</p>
          <NotificationsList compact />
          <Link href={`${base}/notificacoes`} className="pb-pop-link">Ver todas</Link>
        </div>
      ) : null}
      {overlay === "profile" ? <div className="pb-pop pb-desktop-block" role="dialog" aria-label="Perfil"><ProfileMenu /></div> : null}
    </div>
  );
}

const BOTTOM = [
  { id: "inicio", label: "Início", path: "", icon: House },
  { id: "catalogo", label: "Coleções", path: "catalogo", icon: LayoutGrid },
  { id: "favoritos", label: "Favoritos", path: "favoritos", icon: Heart },
] as const;

export function ShellB({ children }: { children: ReactNode }) {
  const { base, screen, overlay, setOverlay, toggleOverlay } = useLab();
  const bare = screen === "acesso";
  const accountish = screen === "conta" || screen === "suporte" || screen === "notificacoes" || screen === "recentes";
  return (
    <div className="lab-root pb">
      <LabStrip />
      {bare ? children : (
        <>
          <header className="pb-header">
            <Link href={base} className="pb-logo" aria-label="Esmeralda Bet — início">
              <img src="/brand/esmeralda-logo.webp" alt="" width={133} height={44} />
            </Link>
            <TopNav />
            <Actions />
          </header>
          {overlay === "search" ? <SearchBand /> : null}
          <main id="conteudo" className="pb-main">{children}</main>
          <footer className="pb-footer">
            <img src="/brand/esmeralda-simbolo.webp" alt="" width={32} height={32} />
            <p>Esmeralda Bet · ambiente de homologação com créditos demonstrativos FCRED. Sem dinheiro real.</p>
            <Link href={`${base}/suporte`}>Suporte</Link>
            <Link href={`${base}/conta?secao=uso-responsavel`}>Uso responsável</Link>
          </footer>
          <nav className="pb-bottom" aria-label="Navegação inferior">
            {BOTTOM.map((b) => (
              <Link key={b.id} href={href(base, b.path)} aria-current={screen === b.path ? "page" : undefined}>
                <b.icon aria-hidden size={22} strokeWidth={1.5} /><span>{b.label}</span>
              </Link>
            ))}
            <button type="button" aria-expanded={overlay === "profile"} aria-current={accountish ? "page" : undefined} onClick={() => toggleOverlay("profile")}>
              <User aria-hidden size={22} strokeWidth={1.5} /><span>Perfil</span>
            </button>
          </nav>
          <div className="pb-mobile-only">
            <Dialog open={overlay === "profile"} onClose={() => setOverlay(null)} label="Perfil" className="pb-profile-sheet">
              <ProfileMenu onNavigate={() => setOverlay(null)} />
            </Dialog>
          </div>
        </>
      )}
      <GameSheet />
      <Toast />
    </div>
  );
}
