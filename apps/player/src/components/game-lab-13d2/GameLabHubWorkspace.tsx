"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Moon, Play, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { SpriteRenderer } from "@/components/game-lab-13d2/ScenePrimitives";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import { AUDITED_PORTFOLIO_40, type PortfolioProviderGroup } from "@/lib/game-lab-13d2/portfolio-registry";
import { useUiStore } from "@/stores/ui-store";

type ProviderFilter = "all" | PortfolioProviderGroup;

const PROVIDER_TABS: ReadonlyArray<{ key: ProviderFilter; label: string }> = [
  { key: "all", label: "Todos (40)" },
  { key: "PG Soft", label: "PG Soft (13)" },
  { key: "TaDa Gaming", label: "TaDa (12)" },
  { key: "Pragmatic Play", label: "Pragmatic (9)" },
  { key: "Outros", label: "Outros (6)" },
];

export function GameLabHubWorkspace() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const [group, setGroup] = useState<ProviderFilter>("all");
  const [query, setQuery] = useState("");

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDITED_PORTFOLIO_40.filter((item) => {
      if (group !== "all" && item.providerGroup !== group) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.family.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  return (
    <div
      data-testid="game-lab-hub"
      className="cz-mobile-surface cz-min-h-dvh flex flex-col overflow-x-clip bg-[var(--background)] text-[var(--foreground)]"
    >
      <header className="cz-pt-safe-compact sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex h-[54px] max-w-[1040px] items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/catalog"
              data-testid="lab-hub-back"
              className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="hidden min-[380px]:inline">Catálogo</span>
            </Link>
            <h1 className="truncate font-[var(--font-display)] text-sm font-extrabold tracking-[-0.02em] min-[420px]:text-base sm:text-lg">
              Lab Multi-Fornecedor 13D.2
            </h1>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth="2">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <Moon aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-6 px-3 py-4 sm:px-5 sm:py-6">
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--foreground)] sm:text-sm"
        >
          <span>
            Pesquisa experimental local · <strong>3 demonstrações originais aprovadas (Família Fortune)</strong> + inventário auditado de <strong>40 títulos</strong> (todos com ativos originais bloqueados por licença). Créditos sintéticos FCRED · Sem dinheiro real.
          </span>
          <Link
            href="/mobile-shell-preview/animation-lab-14d2"
            data-testid="open-animation-lab-14d2-link"
            className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[var(--accent-gold)]/70 bg-[#133524] px-3 text-xs font-extrabold text-[#fef3c7] hover:bg-[#194731]"
          >
            Animation Lab 14D.2 →
          </Link>
        </div>

        <section aria-labelledby="lab-demos-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="lab-demos-heading" className="font-[var(--font-display)] text-base font-extrabold sm:text-lg">
              Demonstrações Originais Aprovadas (3)
            </h2>
            <span className="text-xs font-semibold text-[var(--muted-foreground)]">
              Mesma base de 12 componentes compartilhados · SDK 0.2.0
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ORIGINAL_FORTUNE_DEMOS.map((demo) => (
              <article
                key={demo.slug}
                data-testid={`lab-demo-card-${demo.slug}`}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--accent-gold)]/45 bg-[var(--card)] shadow-sm"
              >
                <div
                  style={{ backgroundImage: `${demo.glowStyle}, linear-gradient(180deg, #0d1c17 0%, #101822 100%)` }}
                  className="flex items-center gap-3 border-b border-[var(--accent-gold)]/30 p-3"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--accent-gold)]/70 bg-[#0d1514]">
                    <SpriteRenderer jpgSrc={demo.jpgSrc} webpSrc={demo.webpSrc} avifSrc={demo.avifSrc} alt={demo.mascotAlt} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-[#f8fafc]">{demo.title}</h3>
                    <p className="text-xs font-medium text-[#cbd5e1]">{demo.subtitle}</p>
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-3 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Ref. estrutural: {demo.structuralReference}
                  </p>
                  <Link
                    href={`/mobile-shell-preview/game-lab-13d2/${demo.slug}`}
                    data-testid={`lab-open-demo-${demo.slug}`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
                  >
                    <Play aria-hidden="true" className="h-4 w-4" />
                    <span>Abrir Demo</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="lab-matrix-heading" className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="lab-matrix-heading" className="font-[var(--font-display)] text-base font-extrabold sm:text-lg">
              Portfólio Auditado ({filteredGames.length}/40)
            </h2>
            <label className="relative flex h-11 min-w-0 items-center rounded-xl border border-[var(--border)] bg-[var(--card)] pl-9 pr-3 sm:w-72">
              <span className="sr-only">Buscar título na matriz</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--muted-foreground)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar título ou família"
                aria-label="Buscar título na matriz"
                className="h-full w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por fornecedor">
            {PROVIDER_TABS.map((tab) => {
              const active = group === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  data-testid={`lab-filter-${tab.key}`}
                  aria-pressed={active}
                  onClick={() => setGroup(tab.key)}
                  className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-extrabold ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredGames.map((item) => (
              <div
                key={item.id}
                data-testid={`lab-portfolio-item-${item.id}`}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold">
                      {String(item.id).padStart(2, "0")}. {item.name}
                    </p>
                    <p className="truncate text-xs text-[var(--muted-foreground)]">
                      {item.provider} · {item.family} · {item.techSummary}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                      item.demoSlug
                        ? "border-[#16b364]/70 bg-[#0d3823] text-[#dcfce7]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
                    }`}
                  >
                    {item.demoSlug ? "Demo Original" : "Auditoria/Spec"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <span className="font-semibold text-[var(--muted-foreground)]">
                    {item.availability} · {item.license}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={item.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
                    >
                      <span>Fonte</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                    {item.demoSlug && (
                      <Link
                        href={`/mobile-shell-preview/game-lab-13d2/${item.demoSlug}`}
                        className="inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-2.5 font-extrabold text-[var(--primary-foreground)]"
                      >
                        Abrir
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
