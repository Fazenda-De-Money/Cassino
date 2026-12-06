"use client";

import Link from "next/link";
import { ArrowLeft, Moon, Search, Sun } from "lucide-react";
import { useMemo, useState } from "react";
import {
  PORTFOLIO_8_GAMES,
  PORTFOLIO_CATEGORIES,
  type PortfolioCategory,
} from "@/lib/portfolio-10d1/portfolio-catalog";
import { useUiStore } from "@/stores/ui-store";

export default function ExperimentalPortfolioGalleryPage() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const [category, setCategory] = useState<PortfolioCategory>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PORTFOLIO_8_GAMES.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (q.length > 0 && !`${item.title} ${item.subtitle} ${item.kindBadge}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  return (
    <div className="cz-mobile-surface cz-min-h-dvh flex flex-col bg-[var(--background)] text-[var(--foreground)]">
      <div
        role="note"
        className="cz-pt-safe-compact cz-px-safe flex min-h-7 items-center justify-center bg-[var(--regulatory-bar-bg)] pb-1 text-center text-[11px] font-semibold text-[var(--regulatory-bar-fg)] sm:text-xs"
      >
        Portfólio Experimental Local · 8 Interfaces Esmeralda Clássica · Créditos fictícios FCRED · Sem dinheiro real.
      </div>

      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/mobile-shell-preview"
              data-testid="portfolio-gallery-back"
              className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="hidden min-[380px]:inline">Vitrine</span>
            </Link>
            <span className="inline-flex items-center gap-2 truncate text-base font-extrabold sm:text-lg">
              <span
                aria-hidden="true"
                className="inline-grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-xs font-extrabold text-[#06180e]"
              >
                ◆
              </span>
              <span className="truncate">Galeria Esmeralda · 8 Interfaces</span>
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-[1120px] flex-1 space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-[var(--font-display)] text-xl font-extrabold tracking-[-0.02em] sm:text-2xl">
              Escolha uma experiência visual
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] sm:text-sm">
              4 modelos canônicos V1 e 4 demonstrações visuais isoladas, focadas no palco em mobile.
            </p>
          </div>

          <label className="relative flex h-11 w-full items-center rounded-xl border border-[var(--border)] bg-[var(--card)] pl-9 pr-3 sm:w-64 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar interface</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar interface"
              aria-label="Buscar interface"
              className="h-full w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none sm:text-sm"
            />
          </label>
        </div>

        <nav aria-label="Categorias do portfólio" className="flex gap-2 overflow-x-auto pb-1">
          {PORTFOLIO_CATEGORIES.map((cat) => {
            const active = category === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat.key)}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-xs font-bold whitespace-nowrap transition-[border-color] ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--primary)]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>

        <section
          aria-label="Grade das 8 interfaces"
          className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-4"
        >
          {filtered.map((game, idx) => (
            <Link
              key={game.slug}
              href={game.href}
              data-testid={`portfolio-card-${game.slug}`}
              className="group flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 transition-[border-color] hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[var(--surface)]">
                <picture>
                  <source type="image/avif" srcSet={game.avifSrcSet} sizes="(max-width: 767px) 46vw, 256px" />
                  <source type="image/webp" srcSet={game.webpSrcSet} sizes="(max-width: 767px) 46vw, 256px" />
                  <img
                    src={game.imageSrc}
                    alt={game.imageAlt}
                    width={768}
                    height={768}
                    loading={idx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                </picture>
                <span
                  className={`absolute left-2 top-2 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                    game.kind === "IMPLEMENTED"
                      ? "border-[var(--primary)]/50 bg-[#0b1f15]/90 text-[#4ade80]"
                      : "border-[#e5b54d]/50 bg-[#181a22]/90 text-[#e5b54d]"
                  }`}
                >
                  {game.kindBadge}
                </span>
              </div>

              <div className="flex flex-col gap-0.5 px-1 pb-1">
                <strong className="truncate text-sm font-extrabold text-[var(--foreground)] sm:text-[15px]">
                  {game.title}
                </strong>
                <span className="truncate text-xs text-[var(--muted-foreground)]">{game.subtitle}</span>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
