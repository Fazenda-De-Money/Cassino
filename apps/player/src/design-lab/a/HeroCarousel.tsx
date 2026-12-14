"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { gameById, type LabGame } from "../data";
import { Cover } from "../shared/ui";
import { useLab } from "../state";
import { href } from "../shared/nav";
import type { CmsBanner } from "@/lib/cms/types";

const INTERVAL_MS = 6000;

type Slide = {
  id: string;
  kicker: string;
  title: string;
  text: string;
  bg: string;
  bgPos?: string;
  bgMobile?: string;
  alt?: string;
  covers: string[];
  primary: { label: string; game?: string; href?: string; to?: string } | null;
  secondary: { label: string; href: string } | null;
};

/** Banner publicado no CMS → slide. Texto puro e caminhos internos já validados no servidor. */
const fromCms = (b: CmsBanner): Slide => ({
  id: `cms-${b.id}`, kicker: b.kicker, title: b.headline, text: b.text, bg: b.desktop, bgMobile: b.mobileSrcSet ?? undefined, alt: b.alt, covers: [],
  primary: b.cta ? { label: b.cta.label, to: b.cta.href } : null, secondary: null,
});

const STATIC_SLIDES: Slide[] = [
  {
    id: "guardioes", kicker: "Nova coleção", title: "Os guardiões chegaram ao catálogo",
    text: "Touro Obsidiana, Lebre de Jade e Guardião Lynx: três mundos, três mecânicas exclusivas.",
    bg: "/art/editorial/home/nobrebet/hero-desktop-1280.webp", bgMobile: "/art/editorial/home/nobrebet/hero-mobile-390.webp 390w, /art/editorial/home/nobrebet/hero-mobile-768.webp 768w", bgPos: "70% 50%", covers: [],
    primary: { label: "Conhecer o Touro", game: "obsidian-bull" }, secondary: { label: "Ver slots", href: "catalogo?cat=slots" },
  },
  {
    id: "mesa", kicker: "Mesa clássica", title: "Roleta, dados e moeda em grafite e bronze",
    text: "Os clássicos de mesa com regras claras e rodadas em créditos de demonstração.",
    bg: "/art/editorial/home/nobrebet/mesa-classica-1600.webp", covers: ["roulette_eu", "dice"],
    primary: { label: "Abrir Roleta", game: "roulette_eu" }, secondary: { label: "Ver clássicos", href: "catalogo?cat=classicos" },
  },
  {
    id: "lua", kicker: "Destaques noturnos", title: "Coelho Lunar e Tigre Imperial",
    text: "Dois guardiões noturnos com respin e rodadas curtas para conhecer sem pressa.",
    bg: "/art/editorial/home/nobrebet/grade-3x3-1600.webp", covers: ["lunar-rabbit", "imperial-tiger"],
    primary: { label: "Abrir Coelho Lunar", game: "lunar-rabbit" }, secondary: { label: "Todos os destaques", href: "catalogo?cat=destaques" },
  },
  {
    id: "rapidos", kicker: "Formatos rápidos", title: "Mines Nobre, Roda Nobre e Plinko",
    text: "Leitura imediata, do tabuleiro ao multiplicador. Ideal para testar a interface.",
    bg: "/art/editorial/home/nobrebet/formatos-rapidos-1600.webp", bgPos: "center 40%", covers: ["mines", "wheel", "arcade-plinko"],
    primary: { label: "Abrir Mines Nobre", game: "mines" }, secondary: { label: "Outros formatos", href: "catalogo?cat=outros" },
  },
];

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function HeroCarousel({ banners = [] }: { banners?: CmsBanner[] }) {
  const SLIDES = [...banners.map(fromCms), ...STATIC_SLIDES];
  const { base, openGame } = useLab();
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const root = useRef<HTMLElement>(null);
  const swipeX = useRef<number | null>(null);
  const n = SLIDES.length;

  const goTo = useCallback((next: number, d: 1 | -1) => {
    const target = (next + n) % n;
    if (target === index) return;
    setDir(d);
    setPrev(index);
    setIndex(target);
  }, [n, index]);

  // Autoplay: pausa com hover/foco, aba oculta, botão de pausa ou movimento reduzido.
  const paused = !playing || hovered;
  useEffect(() => {
    if (paused || reducedMotion()) return;
    const t = window.setTimeout(() => { if (!document.hidden) goTo(index + 1, 1); }, INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [paused, index, goTo]);

  // Paralaxe leve do cartão de capas acompanhando o ponteiro.
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || !root.current || reducedMotion()) return;
    const r = root.current.getBoundingClientRect();
    root.current.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    root.current.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };

  const primary = (s: Slide) => {
    if (!s.primary) return null;
    if (s.primary.to) return <Link href={s.primary.to} className="lab-btn lab-btn-primary pa-shine">{s.primary.label}</Link>;
    const g = s.primary.game ? gameById(s.primary.game) : undefined;
    return g ? (
      <button type="button" className="lab-btn lab-btn-primary pa-shine" onClick={() => openGame(g)}>{s.primary.label}</button>
    ) : (
      <Link href={href(base, s.primary.href ?? "")} className="lab-btn lab-btn-primary pa-shine">{s.primary.label}</Link>
    );
  };

  return (
    <section
      ref={root}
      className="pa-hero"
      data-dir={dir}
      data-paused={paused || undefined}
      aria-roledescription="carrossel"
      aria-label="Destaques da semana"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => { setHovered(false); root.current?.style.setProperty("--px", "0"); root.current?.style.setProperty("--py", "0"); }}
      onPointerMove={onMove}
      onPointerDown={(e) => { if (e.pointerType !== "mouse") swipeX.current = e.clientX; }}
      onPointerUp={(e) => {
        const start = swipeX.current; swipeX.current = null;
        if (start === null) return;
        const dx = e.clientX - start;
        if (Math.abs(dx) > 40) { if (dx < 0) goTo(index + 1, 1); else goTo(index - 1, -1); }
      }}
      onFocus={() => setHovered(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHovered(false); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") goTo(index + 1, 1); if (e.key === "ArrowLeft") goTo(index - 1, -1); }}
    >
      <div className="pa-hero-track" aria-live={paused ? "polite" : "off"}>
        {SLIDES.map((s, i) => {
          const state = i === index ? (prev !== null ? "entering" : "active") : i === prev ? "leaving" : "idle";
          const loadMedia = state !== "idle";
          const covers = loadMedia ? s.covers.map(gameById).filter((g): g is LabGame => !!g) : [];
          return (
            <article
              key={s.id}
              className="pa-slide"
              data-state={state}
              aria-roledescription="slide"
              aria-label={`${i + 1} de ${n}: ${s.title}`}
              aria-hidden={i !== index}
              inert={i !== index}
              onAnimationEnd={(e) => { if (e.target === e.currentTarget && state === "leaving") setPrev(null); }}
            >
              {loadMedia ? (
                <picture>
                  {s.bgMobile ? <source media="(max-width: 767px)" srcSet={s.bgMobile} sizes="100vw" /> : null}
                  <img
                    className="pa-slide-bg"
                    src={s.bg}
                    alt={s.alt ?? ""}
                    width={1280}
                    height={372}
                    style={{ objectPosition: s.bgPos } as CSSProperties}
                    loading="eager"
                    decoding={i === 0 ? "sync" : "async"}
                    fetchPriority={i === 0 ? "high" : "low"}
                  />
                </picture>
              ) : (
                <div className="pa-slide-bg" aria-hidden="true" />
              )}
              <div className="pa-slide-copy">
                <span className="pa-slide-kicker">{s.kicker}</span>
                {i === 0 ? <h1>{s.title}</h1> : <h2>{s.title}</h2>}
                <p>{s.text}</p>
                <div className="pa-slide-actions">
                  {primary(s)}
                  {s.secondary ? <Link href={href(base, s.secondary.href)} className="lab-btn lab-btn-ghost">{s.secondary.label}</Link> : null}
                </div>
              </div>
              {covers.length ? (
                <div className="pa-slide-covers" data-count={covers.length} aria-hidden>
                  {covers.map((g, ci) => <Cover key={g.id} game={g} sizes="180px" className={`pa-slide-cover c${ci}`} />)}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="pa-hero-controls">
        <button type="button" className="pa-hero-arrow pa-hero-step" aria-label="Destaque anterior" onClick={() => goTo(index - 1, -1)}><ChevronLeft aria-hidden size={18} /></button>
        <div className="pa-hero-dots" role="group" aria-label="Escolher destaque">
          {SLIDES.map((s, i) => (
            <button key={s.id} type="button" className="pa-hero-dot" aria-label={`Ir para ${s.title}`} aria-current={i === index ? "true" : undefined}
              onClick={() => goTo(i, i >= index ? 1 : -1)}>
              <span className="pa-hero-dot-fill" style={{ animationDuration: `${INTERVAL_MS}ms` }} key={i === index ? `on-${index}` : "off"} />
            </button>
          ))}
        </div>
        <button type="button" className="pa-hero-arrow pa-hero-step" aria-label="Próximo destaque" onClick={() => goTo(index + 1, 1)}><ChevronRight aria-hidden size={18} /></button>
        <button type="button" className="pa-hero-arrow" aria-label={playing ? "Pausar rotação" : "Retomar rotação"} aria-pressed={!playing} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
        </button>
      </div>
    </section>
  );
}
