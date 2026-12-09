"use client";

import { ChevronLeft, ChevronRight, Coins, HeartHandshake, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACCOUNT_SECTIONS, FEATURED_GAMES, LAB_CATEGORIES, filterGames, gameById, parseLabCategory, type LabGame } from "../data";
import { AccountSectionBody, AuthFlow, AuthStepSwitcher, AuthTabs, useAuthStep, NotificationsList, SignOutButton, SupportTopics } from "../shared/screens";
import { Cover, EmptyState, GameCard } from "../shared/ui";
import { useLab } from "../state";
import { HeroCarousel } from "./HeroCarousel";

const GRID_SIZES = "(max-width: 767px) 31vw, (max-width: 1279px) 20vw, 180px";

function Shelf({ title, games, moreHref, priority }: { title: string; games: LabGame[]; moreHref?: string; priority?: boolean }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const sync = useCallback(() => {
    const t = track.current;
    if (t) setEdge({ start: t.scrollLeft <= 2, end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 2 });
  }, []);
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    const ro = new ResizeObserver(sync);
    ro.observe(t);
    return () => ro.disconnect();
  }, [sync]);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: "smooth" });
  if (!games.length) return null;
  return (
    <section className="pa-shelf" aria-label={title}>
      <div className="pa-shelf-head">
        <h2>{title}</h2>
        <div className="pa-shelf-tools">
          {moreHref ? <Link href={moreHref} className="pa-more">Ver todos <ChevronRight aria-hidden size={14} /></Link> : null}
          <button type="button" className="lab-icon-btn pa-desktop-only" aria-label={`${title}: anteriores`} disabled={edge.start} hidden={edge.start && edge.end} onClick={() => scroll(-1)}><ChevronLeft aria-hidden size={20} strokeWidth={1.75} /></button>
          <button type="button" className="lab-icon-btn pa-desktop-only" aria-label={`${title}: próximos`} disabled={edge.end} hidden={edge.start && edge.end} onClick={() => scroll(1)}><ChevronRight aria-hidden size={20} strokeWidth={1.75} /></button>
        </div>
      </div>
      <ul className="pa-shelf-track" ref={track} onScroll={sync}>
        {games.map((g, i) => <li key={g.id}><GameCard game={g} sizes="(max-width: 767px) 34vw, 176px" priority={priority && i < 4} /></li>)}
      </ul>
    </section>
  );
}

function Chips({ active }: { active: string }) {
  const { base } = useLab();
  return (
    <nav className="pa-chips" aria-label="Categorias">
      {LAB_CATEGORIES.map((c) => (
        <Link key={c.key} href={c.key === "todos" ? `${base}/catalogo` : `${base}/catalogo?cat=${c.key}`} aria-current={active === c.key ? "page" : undefined} scroll={false}>
          {c.short}
        </Link>
      ))}
    </nav>
  );
}

function HomeA() {
  const { base, recents } = useLab();
  const recent = recents.map(gameById).filter((g): g is LabGame => !!g);
  return (
    <div className="pa-page">
      <HeroCarousel />
      <Chips active="" />
      {recent.length ? <Shelf title="Continue de onde parou" games={recent} /> : null}
      <Shelf title="Destaques" games={FEATURED_GAMES} moreHref={`${base}/catalogo?cat=destaques`} />
      <Shelf title="Slots" games={filterGames("slots")} moreHref={`${base}/catalogo?cat=slots`} />
      <Shelf title="Mesa e clássicos" games={filterGames("classicos")} moreHref={`${base}/catalogo?cat=classicos`} />
      <Shelf title="Outros formatos" games={filterGames("outros")} moreHref={`${base}/catalogo?cat=outros`} />
    </div>
  );
}

function CatalogA() {
  const params = useSearchParams();
  const cat = parseLabCategory(params.get("cat"));
  const [q, setQ] = useState("");
  const games = filterGames(cat, q);
  const label = LAB_CATEGORIES.find((c) => c.key === cat)!.label;
  return (
    <div className="pa-page">
      <div className="pa-page-head">
        <h1>{cat === "todos" ? "Catálogo" : label}</h1>
        <p className="pa-count" aria-live="polite">{games.length} {games.length === 1 ? "título" : "títulos"}</p>
      </div>
      <div className="pa-toolbar">
        <Chips active={cat} />
        <input className="pa-filter" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar nesta lista" aria-label="Filtrar jogos nesta lista" />
      </div>
      {games.length ? (
        <ul className="pa-grid">{games.map((g, i) => <li key={g.id}><GameCard game={g} sizes={GRID_SIZES} priority={i < 6} /></li>)}</ul>
      ) : (
        <EmptyState title="Nenhum jogo encontrado" text="Tente outro termo ou limpe o filtro." action={<button type="button" className="lab-btn lab-btn-quiet" onClick={() => setQ("")}>Limpar filtro</button>} />
      )}
    </div>
  );
}

function ListPage({ title, ids, empty }: { title: string; ids: string[]; empty: [string, string] }) {
  const { base } = useLab();
  const games = ids.map(gameById).filter((g): g is LabGame => !!g);
  return (
    <div className="pa-page">
      <div className="pa-page-head"><h1>{title}</h1><p className="pa-count">{games.length} {games.length === 1 ? "título" : "títulos"}</p></div>
      {games.length ? (
        <ul className="pa-grid">{games.map((g) => <li key={g.id}><GameCard game={g} sizes={GRID_SIZES} /></li>)}</ul>
      ) : (
        <EmptyState title={empty[0]} text={empty[1]} action={<Link className="lab-btn lab-btn-primary" href={`${base}/catalogo`}>Explorar o catálogo</Link>} />
      )}
    </div>
  );
}

function AccountA() {
  const params = useSearchParams();
  const router = useRouter();
  const { base } = useLab();
  const current = params.get("secao");
  const section = ACCOUNT_SECTIONS.find((s) => s.key === current);
  return (
    <div className="pa-page">
      <div className="pa-page-head"><h1>Minha conta</h1></div>
      <div className="pa-account" data-detail={section ? "true" : "false"}>
        <nav className="pa-account-nav" aria-label="Seções da conta">
          <ul>
            {ACCOUNT_SECTIONS.map((s) => (
              <li key={s.key}>
                <Link href={`${base}/conta?secao=${s.key}`} scroll={false} aria-current={section?.key === s.key ? "page" : undefined}>
                  <span>{s.label}</span><small>{s.description}</small>
                  <ChevronRight aria-hidden size={16} strokeWidth={1.75} />
                </Link>
              </li>
            ))}
            <li><Link href={`${base}/suporte`}><span>Suporte</span><small>Perguntas frequentes e contato.</small><ChevronRight aria-hidden size={16} strokeWidth={1.75} /></Link></li>
          </ul>
          <SignOutButton className="lab-btn lab-btn-quiet pa-account-signout" />
        </nav>
        <section className="pa-account-panel" aria-label={section?.label ?? "Perfil"}>
          {section ? (
            <button type="button" className="pa-back pa-mobile-only" onClick={() => router.push(`${base}/conta`, { scroll: false })}><ChevronLeft aria-hidden size={18} /> Minha conta</button>
          ) : null}
          <h2>{section?.label ?? "Perfil"}</h2>
          <p className="pa-panel-lead">{section?.description ?? ACCOUNT_SECTIONS[0].description}</p>
          <AccountSectionBody section={section?.key ?? "perfil"} />
        </section>
      </div>
    </div>
  );
}

const AUTH_PERKS = [
  { icon: Coins, t: "Créditos de demonstração", d: "Nenhum valor real entra ou sai da conta." },
  { icon: ShieldCheck, t: "Acesso protegido", d: "Verificação em duas etapas e sessões visíveis." },
  { icon: HeartHandshake, t: "Uso responsável", d: "Lembretes de pausa e limites desde o primeiro dia." },
];

function AuthA() {
  const step = useAuthStep();
  const covers = ["obsidian-bull", "jade-hare", "guardian-lynx"].map(gameById).filter((g): g is LabGame => !!g);
  return (
    <div className="pa-auth">
      <div className="pa-auth-art">
        <div className="pa-auth-art-bg" aria-hidden />
        <div className="pa-auth-art-copy">
          <span className="pa-slide-kicker">Esmeralda Bet · homologação</span>
          <p className="pa-auth-headline">Um catálogo inteiro para explorar, sem dinheiro real.</p>
          <ul className="pa-auth-perks">
            {AUTH_PERKS.map(({ icon: Icon, t, d }) => (
              <li key={t}><span className="pa-auth-perk-ic"><Icon aria-hidden size={18} /></span><span><strong>{t}</strong><small>{d}</small></span></li>
            ))}
          </ul>
        </div>
        <div className="pa-auth-fan" aria-hidden>
          {covers.map((g, i) => <Cover key={g.id} game={g} sizes="160px" className={`pa-auth-fan-c c${i}`} />)}
        </div>
      </div>
      {/* Só no mobile/tablet: faixa de arte viva acima do cartão. */}
      <div className="pa-auth-mband" data-step={step === "cadastro" ? "cadastro" : step === "mfa" ? "mfa" : "entrar"} aria-hidden>
        <span className="pa-auth-mband-glow" />
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={`pa-spark s${i}`} />)}
        <div className="pa-auth-mfan">
          {covers.map((g, i) => <Cover key={g.id} game={g} sizes="110px" className={`pa-auth-mfan-c c${i}`} />)}
        </div>
        <span className="pa-auth-mband-tag">{step === "cadastro" ? "Cadastro por convite" : step === "mfa" ? "Quase lá" : "Bem-vindo de volta"}</span>
      </div>
      <div className="pa-auth-panel">
        <div className="pa-auth-card">
          <img src="/brand/logo_principal.svg" alt="Esmeralda Bet" width={176} height={38} />
          <AuthTabs />
          <AuthFlow rich />
          <AuthStepSwitcher />
        </div>
        <ul className="pa-auth-mperks" aria-label="Nesta conta">
          {AUTH_PERKS.map(({ icon: Icon, t }) => <li key={t}><Icon aria-hidden size={16} /><span>{t}</span></li>)}
        </ul>
      </div>
    </div>
  );
}

export function ScreenA({ screen }: { screen: string }) {
  const { favorites, recents } = useLab();
  switch (screen) {
    case "": return <HomeA />;
    case "catalogo": return <CatalogA />;
    case "favoritos": return <ListPage title="Favoritos" ids={favorites} empty={["Você ainda não tem favoritos", "Toque no coração de uma capa para guardá-la aqui."]} />;
    case "recentes": return <ListPage title="Recentes" ids={recents} empty={["Nada por aqui ainda", "As fichas que você abrir aparecem nesta lista."]} />;
    case "conta": return <AccountA />;
    case "notificacoes": return <div className="pa-page pa-narrow"><div className="pa-page-head"><h1>Notificações</h1></div><NotificationsList /></div>;
    case "suporte": return <div className="pa-page pa-narrow"><div className="pa-page-head"><h1>Suporte</h1></div><SupportTopics /></div>;
    case "acesso": return <AuthA />;
    default: return null;
  }
}
