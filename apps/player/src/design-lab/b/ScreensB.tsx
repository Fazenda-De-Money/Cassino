"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCOUNT_SECTIONS, LAB_CATEGORIES, filterGames, gameById, parseLabCategory, type LabGame } from "../data";
import { AccountSectionBody, AuthFlow, AuthStepSwitcher, NotificationsList, SignOutButton, SupportTopics } from "../shared/screens";
import { EmptyState, GameCard } from "../shared/ui";
import { useLab } from "../state";

const pick = (ids: string[]) => ids.map(gameById).filter((g): g is LabGame => !!g);

/** Coleções editoriais (curadoria sobre os 15 títulos reais). */
const COLLECTIONS = [
  {
    id: "guardioes",
    title: "Os guardiões",
    text: "Personagens da casa em grades 3-4-3 e 3×3, cada um com seu templo e sua mecânica.",
    games: pick(["obsidian-bull", "jade-hare", "guardian-lynx", "lunar-rabbit", "imperial-tiger"]),
  },
  {
    id: "mesa",
    title: "Mesa clássica",
    text: "Nogueira, latão e vidro esmeralda: roleta, dados, moeda, cilindros e roda.",
    games: pick(["roulette_eu", "dice", "coinflip", "slots_3x1", "wheel"]),
  },
  {
    id: "formatos",
    title: "Formatos rápidos",
    text: "Rodadas curtas e leitura imediata, do tabuleiro de Mines ao multiplicador alvo.",
    games: pick(["mines", "crash", "jackpot", "plinko", "limbo"]),
  },
];

const SIZES = "(max-width: 767px) 45vw, (max-width: 1279px) 22vw, 200px";

function Tabs({ active }: { active: string }) {
  const { base } = useLab();
  return (
    <nav className="pb-tabs" aria-label="Categorias">
      {LAB_CATEGORIES.map((c) => (
        <Link key={c.key} href={c.key === "todos" ? `${base}/catalogo` : `${base}/catalogo?cat=${c.key}`} aria-current={active === c.key ? "page" : undefined} scroll={false}>{c.short}</Link>
      ))}
    </nav>
  );
}

function HomeB() {
  const { base } = useLab();
  return (
    <>
      <section className="pb-hero" aria-labelledby="pb-hero-t">
        <picture>
          <source media="(max-width: 767px)" srcSet="/art/editorial/home/hero-mobile-768.webp 768w, /art/editorial/home/hero-mobile-1080.webp 1080w" sizes="100vw" />
          <img src="/art/editorial/home/hero-desktop-2560.webp" srcSet="/art/editorial/home/hero-desktop-1280.webp 1280w, /art/editorial/home/hero-desktop-2560.webp 2560w" sizes="100vw" alt="Touro, Lince e Lebre, guardiões da Esmeralda Bet, sob os arcos de um templo de jade" width={2560} height={744} fetchPriority="high" data-enter />
        </picture>
        <div className="pb-hero-copy">
          <h1 id="pb-hero-t">O templo de jade abriu as portas</h1>
          <p>Três guardiões, três mecânicas. Conheça a nova coleção em demonstração.</p>
          <div className="pb-hero-actions">
            <a href="#guardioes" className="lab-btn lab-btn-primary">Conhecer os guardiões</a>
            <Link href={`${base}/catalogo`} className="lab-btn pb-btn-ghost">Todas as coleções</Link>
          </div>
        </div>
      </section>
      <div className="pb-wrap">
        <Tabs active="" />
        {COLLECTIONS.map((c, ci) => (
          <section key={c.id} id={c.id} className="pb-chapter" aria-labelledby={`${c.id}-t`}>
            <header className="pb-chapter-head">
              <h2 id={`${c.id}-t`}>{c.title}</h2>
              <p>{c.text}</p>
              <span className="pb-chapter-count">{c.games.length} títulos</span>
            </header>
            <ul className="pb-grid">
              {c.games.map((g, i) => <li key={g.id}><GameCard game={g} sizes={SIZES} priority={ci === 0 && i < 4} /></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function CatalogB() {
  const cat = parseLabCategory(useSearchParams().get("cat"));
  const [order, setOrder] = useState<"curadoria" | "az">("curadoria");
  const games = filterGames(cat);
  const list = order === "az" ? [...games].sort((a, b) => a.title.localeCompare(b.title, "pt-BR")) : games;
  return (
    <div className="pb-wrap pb-page">
      <header className="pb-page-head">
        <h1>{cat === "todos" ? "Coleções" : LAB_CATEGORIES.find((c) => c.key === cat)!.label}</h1>
        <p>{games.length} títulos em demonstração</p>
      </header>
      <div className="pb-catalog-bar">
        <Tabs active={cat} />
        <div className="lab-field pb-order">
          <label htmlFor="pb-order" className="lab-sr">Ordenar</label>
          <select id="pb-order" value={order} onChange={(e) => setOrder(e.target.value as "curadoria" | "az")}>
            <option value="curadoria">Ordem da curadoria</option>
            <option value="az">Título de A a Z</option>
          </select>
        </div>
      </div>
      <ul className="pb-grid pb-grid-wide">{list.map((g, i) => <li key={g.id}><GameCard game={g} sizes={SIZES} priority={i < 5} /></li>)}</ul>
    </div>
  );
}

function ListB({ title, lead, ids, empty }: { title: string; lead: string; ids: string[]; empty: [string, string] }) {
  const { base } = useLab();
  const games = pick(ids);
  return (
    <div className="pb-wrap pb-page">
      <header className="pb-page-head"><h1>{title}</h1><p>{lead}</p></header>
      {games.length ? <ul className="pb-grid pb-grid-wide">{games.map((g) => <li key={g.id}><GameCard game={g} sizes={SIZES} /></li>)}</ul>
        : <EmptyState title={empty[0]} text={empty[1]} action={<Link className="lab-btn lab-btn-primary" href={`${base}/catalogo`}>Ver coleções</Link>} />}
    </div>
  );
}

/** Conta em coluna editorial única: índice fixo + todas as seções em sequência. */
function AccountB() {
  const target = useSearchParams().get("secao");
  const [active, setActive] = useState(target ?? "perfil");
  useEffect(() => {
    if (target) document.getElementById(`sec-${target}`)?.scrollIntoView({ block: "start" });
  }, [target]);
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      const v = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) setActive(v.target.id.replace("sec-", ""));
    }, { rootMargin: "-20% 0px -70% 0px" });
    document.querySelectorAll(".pb-acc-section").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className="pb-wrap pb-page pb-account">
      <header className="pb-page-head"><h1>Minha conta</h1><p>Perfil, segurança e preferências da sessão de demonstração.</p></header>
      <div className="pb-acc-layout">
        <nav className="pb-acc-index" aria-label="Seções da conta">
          {ACCOUNT_SECTIONS.map((s) => (
            <a key={s.key} href={`#sec-${s.key}`} aria-current={active === s.key ? "true" : undefined}>{s.label}</a>
          ))}
        </nav>
        <div className="pb-acc-body">
          {ACCOUNT_SECTIONS.map((s) => (
            <section key={s.key} id={`sec-${s.key}`} className="pb-acc-section" aria-labelledby={`h-${s.key}`}>
              <h2 id={`h-${s.key}`}>{s.label}</h2>
              <p className="pb-acc-desc">{s.description}</p>
              <AccountSectionBody section={s.key} />
            </section>
          ))}
          <SignOutButton className="lab-btn lab-btn-quiet" />
        </div>
      </div>
    </div>
  );
}

function AuthB() {
  return (
    <div className="pb-auth">
      <div className="pb-auth-art">
        <img src="/art/auth-18c/backdrops/portal-emerald-gold.webp" alt="" width={1600} height={900} />
        <p className="pb-auth-quote">Um templo de jade, três guardiões e créditos que nunca são dinheiro real.</p>
      </div>
      <div className="pb-auth-panel">
        <img src="/brand/logo_principal.svg" alt="Esmeralda Bet" width={190} height={40} />
        <AuthFlow />
        <AuthStepSwitcher />
      </div>
    </div>
  );
}

export function ScreenB({ screen }: { screen: string }) {
  const { favorites, recents } = useLab();
  switch (screen) {
    case "": return <HomeB />;
    case "catalogo": return <CatalogB />;
    case "favoritos": return <ListB title="Favoritos" lead="Os títulos que você guardou." ids={favorites} empty={["Sua lista está vazia", "Toque no coração de uma capa para guardá-la aqui."]} />;
    case "recentes": return <ListB title="Recentes" lead="Fichas abertas nesta sessão." ids={recents} empty={["Nada por aqui ainda", "As fichas que você abrir aparecem nesta lista."]} />;
    case "conta": return <AccountB />;
    case "notificacoes": return <div className="pb-wrap pb-page pb-narrow"><header className="pb-page-head"><h1>Notificações</h1></header><NotificationsList /></div>;
    case "suporte": return <div className="pb-wrap pb-page pb-narrow"><header className="pb-page-head"><h1>Suporte</h1><p>Respostas rápidas e contato com a equipe.</p></header><SupportTopics /></div>;
    case "acesso": return <AuthB />;
    default: return null;
  }
}
