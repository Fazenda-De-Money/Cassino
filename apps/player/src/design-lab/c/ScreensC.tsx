"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ACCOUNT_SECTIONS, FEATURED_GAMES, LAB_CATEGORIES, filterGames, gameById, parseLabCategory, type LabGame } from "../data";
import { AccountSectionBody, AuthFlow, AuthStepSwitcher, NotificationsList, SignOutButton, SupportTopics } from "../shared/screens";
import { Cover, EmptyState, FavButton, GameCard } from "../shared/ui";
import { useLab } from "../state";

const SIZES = "(max-width: 767px) 30vw, (max-width: 1279px) 18vw, 168px";

/** Destaque interativo: lista de títulos à direita troca o palco (crossfade). */
function Spotlight() {
  const [idx, setIdx] = useState(0);
  const { openGame } = useLab();
  const g = FEATURED_GAMES[idx];
  return (
    <section className="pc-spot" aria-labelledby="pc-spot-t">
      <div className="pc-spot-stage">
        <div className="pc-spot-cover" key={g.id}>
          <Cover game={g} sizes="(max-width: 359px) 104px, (max-width: 767px) 132px, (max-width: 1279px) 220px, 280px" priority />
        </div>
        <div className="pc-spot-copy">
          <p className="pc-spot-kicker">Em destaque</p>
          <h1 id="pc-spot-t" key={`t-${g.id}`} className={g.embeddedTitle ? "pc-spot-title-meta" : undefined}>{g.title}</h1>
          <p className="pc-spot-meta">{g.categoryLabel} · créditos demonstrativos FCRED</p>
          <div className="pc-spot-actions">
            <button type="button" className="lab-btn lab-btn-primary" onClick={() => openGame(g)}><Play aria-hidden size={18} strokeWidth={2} /> Ver ficha</button>
            <FavButton game={g} className="lab-fav-inline" />
          </div>
        </div>
      </div>
      <div className="pc-spot-list" role="tablist" aria-label="Títulos em destaque" aria-orientation="vertical">
        {FEATURED_GAMES.map((f, i) => (
          <button key={f.id} type="button" role="tab" aria-selected={i === idx} className="pc-spot-item" onClick={() => setIdx(i)}>
            <Cover game={f} sizes="44px" className="pc-spot-thumb" />
            <span>{f.title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function HomeC() {
  const { base } = useLab();
  const tiles = [
    { key: "slots", label: "Slots", n: filterGames("slots").length },
    { key: "classicos", label: "Mesa e clássicos", n: filterGames("classicos").length },
    { key: "outros", label: "Outros formatos", n: filterGames("outros").length },
  ].map((t) => ({ ...t, art: filterGames(t.key as "slots").filter((g) => !g.embeddedTitle).slice(0, 2) }));
  return (
    <div className="pc-page">
      <Spotlight />
      <section aria-labelledby="pc-cat-t" className="pc-block">
        <h2 id="pc-cat-t" className="pc-h2">Categorias</h2>
        <ul className="pc-tiles">
          {tiles.map((t) => (
            <li key={t.key}><Link href={`${base}/catalogo?cat=${t.key}`}><span className="pc-tile-text"><span>{t.label}</span><small>{t.n} títulos</small></span><span className="pc-tile-art" aria-hidden>{t.art.map((g) => <Cover key={g.id} game={g} sizes="64px" />)}</span></Link></li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="pc-all-t" className="pc-block">
        <div className="pc-block-head"><h2 id="pc-all-t" className="pc-h2">Todos os jogos</h2><Link href={`${base}/catalogo`} className="pc-link">Abrir catálogo</Link></div>
        <ul className="pc-grid">{filterGames("todos").map((g) => <li key={g.id}><GameCard game={g} sizes={SIZES} /></li>)}</ul>
      </section>
    </div>
  );
}

function CatalogC() {
  const { base } = useLab();
  const cat = parseLabCategory(useSearchParams().get("cat"));
  const [q, setQ] = useState("");
  const games = filterGames(cat, q);
  return (
    <div className="pc-page pc-catalog">
      <aside className="pc-filters" aria-label="Filtros">
        <h1 className="pc-h1">Catálogo</h1>
        <div className="lab-field">
          <label htmlFor="pc-q" className="lab-sr">Filtrar por nome</label>
          <input id="pc-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por nome" />
        </div>
        <nav className="pc-filter-list" aria-label="Categorias">
          {LAB_CATEGORIES.map((c) => (
            <Link key={c.key} href={c.key === "todos" ? `${base}/catalogo` : `${base}/catalogo?cat=${c.key}`} scroll={false} aria-current={cat === c.key ? "page" : undefined}>
              <span>{c.short}</span><small>{filterGames(c.key).length}</small>
            </Link>
          ))}
        </nav>
      </aside>
      <div className="pc-results">
        <p className="pc-results-count" aria-live="polite">{games.length} {games.length === 1 ? "resultado" : "resultados"}</p>
        {games.length ? <ul className="pc-grid">{games.map((g, i) => <li key={g.id}><GameCard game={g} sizes={SIZES} priority={i < 8} /></li>)}</ul>
          : <EmptyState title="Nenhum resultado" text="Ajuste o filtro ou escolha outra categoria." action={<button type="button" className="lab-btn lab-btn-quiet" onClick={() => setQ("")}>Limpar filtro</button>} />}
      </div>
    </div>
  );
}

function ListC({ title, ids, empty }: { title: string; ids: string[]; empty: [string, string] }) {
  const { base } = useLab();
  const games = ids.map(gameById).filter((g): g is LabGame => !!g);
  return (
    <div className="pc-page">
      <div className="pc-block-head"><h1 className="pc-h1">{title}</h1><span className="pc-results-count">{games.length}</span></div>
      {games.length ? <ul className="pc-grid">{games.map((g) => <li key={g.id}><GameCard game={g} sizes={SIZES} /></li>)}</ul>
        : <EmptyState title={empty[0]} text={empty[1]} action={<Link className="lab-btn lab-btn-primary" href={`${base}/catalogo`}>Abrir catálogo</Link>} />}
    </div>
  );
}

function AccountC() {
  const { base } = useLab();
  const router = useRouter();
  const sec = useSearchParams().get("secao");
  const current = ACCOUNT_SECTIONS.find((s) => s.key === sec) ?? ACCOUNT_SECTIONS[0];
  return (
    <div className="pc-page pc-account">
      <div className="pc-block-head"><h1 className="pc-h1">Minha conta</h1><SignOutButton className="lab-btn lab-btn-quiet" /></div>
      <div className="pc-acc-tabs" role="tablist" aria-label="Seções da conta">
        {ACCOUNT_SECTIONS.map((s) => (
          <button key={s.key} type="button" role="tab" aria-selected={current.key === s.key} aria-controls="pc-acc-panel" onClick={() => router.replace(`${base}/conta?secao=${s.key}`, { scroll: false })}>{s.label}</button>
        ))}
      </div>
      <section id="pc-acc-panel" role="tabpanel" aria-labelledby="pc-acc-h" className="pc-acc-panel" key={current.key}>
        <h2 id="pc-acc-h" className="pc-h2">{current.label}</h2>
        <p className="pc-acc-desc">{current.description}</p>
        <AccountSectionBody section={current.key} />
      </section>
    </div>
  );
}

function AuthC() {
  const covers = FEATURED_GAMES.slice(0, 3);
  return (
    <div className="pc-auth">
      <div className="pc-auth-strip" aria-hidden>{covers.map((g) => <Cover key={g.id} game={g} sizes="120px" />)}</div>
      <div className="pc-auth-col">
        <div className="pc-auth-brand"><img src="/brand/logo_simbolo.svg" alt="" width={40} height={40} /><span>Esmeralda Bet</span></div>
        <AuthFlow />
        <AuthStepSwitcher />
      </div>
      <div className="pc-auth-side" aria-hidden>
        {covers.map((g) => <Cover key={g.id} game={g} sizes="220px" />)}
      </div>
    </div>
  );
}

export function ScreenC({ screen }: { screen: string }) {
  const { favorites, recents } = useLab();
  switch (screen) {
    case "": return <HomeC />;
    case "catalogo": return <CatalogC />;
    case "favoritos": return <ListC title="Favoritos" ids={favorites} empty={["Nenhum favorito", "Use o coração em qualquer capa para salvar aqui."]} />;
    case "recentes": return <ListC title="Recentes" ids={recents} empty={["Sem histórico", "As fichas que você abrir aparecem aqui."]} />;
    case "conta": return <AccountC />;
    case "notificacoes": return <div className="pc-page pc-narrow"><h1 className="pc-h1">Notificações</h1><NotificationsList /></div>;
    case "suporte": return <div className="pc-page pc-narrow"><h1 className="pc-h1">Suporte</h1><SupportTopics /></div>;
    case "acesso": return <AuthC />;
    default: return null;
  }
}
