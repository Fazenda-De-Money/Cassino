"use client";

import { Play, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EMERALD_CATALOG_CARDS, EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { MobileFilterSheet } from "@/components/layout/mobile";
import {
  EMERALD_CATEGORY_FILTERS,
  type ShowcaseCategory,
} from "@/config/emerald-catalog-showcase";
import { EXPERIMENTAL_VISUAL_DEMOS, toExperimentalDemoCardItem } from "@/config/experimental-demos";
import { cn } from "@/lib/cn";

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function subscribeDesktopMq(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getDesktopMqSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(min-width: 1024px)").matches;
}

/** Vitrine principal Esmeralda Clássica simplificada Mobile First com os 4 modelos congelados. */
export function EmeraldHomeShowcase() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | ShowcaseCategory>("all");
  const [sortOrder, setSortOrder] = useState<"default" | "az">("default");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeDesktopMq, getDesktopMqSnapshot, () => false);

  const filteredModels = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    const base = EMERALD_CATALOG_CARDS.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (q.length > 0 && !normalizeSearchText(m.searchKeywords).includes(q)) return false;
      return true;
    });
    if (sortOrder === "az") {
      return [...base].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    }
    return base;
  }, [query, category, sortOrder]);

  const filteredDemos = useMemo(() => {
    if (category !== "all") return [];
    const q = normalizeSearchText(query.trim());
    const base = EXPERIMENTAL_VISUAL_DEMOS.map(toExperimentalDemoCardItem).filter((d) =>
      q.length === 0 ? true : normalizeSearchText(d.searchKeywords).includes(q),
    );
    if (sortOrder === "az") {
      return [...base].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    }
    return base;
  }, [query, category, sortOrder]);

  const activeFilterCount = (category !== "all" ? 1 : 0) + (sortOrder !== "default" ? 1 : 0);

  function clearFilters() {
    setQuery("");
    setCategory("all");
    setSortOrder("default");
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      <section aria-label="Busca e filtros">
        <div className="flex items-center gap-2">
          <label className="relative flex h-12 min-w-0 flex-1 items-center rounded-md border border-[var(--border)] bg-[var(--card)] pl-10 pr-3 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar simulação</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar simulação"
              aria-label="Buscar simulação"
              className="h-full min-h-11 w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          {!isDesktop ? (
            <button
              ref={filterBtnRef}
              type="button"
              data-testid="home-filters-trigger"
              aria-expanded={filterSheetOpen}
              aria-controls="home-filter-sheet"
              onClick={() => setFilterSheetOpen(true)}
              className="inline-flex h-12 min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Filtros</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[11px] font-bold text-[var(--primary-foreground)]">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        <div
          className="mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          role="group"
          aria-label="Categorias"
        >
          {EMERALD_CATEGORY_FILTERS.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.key)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors duration-150 sm:px-3.5 sm:text-sm",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      <section id="modelos" aria-labelledby="section-featured-models">
        <div className="mb-2.5 flex items-center justify-between gap-2 sm:mb-4">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]"
            >
              <Play className="ml-0.5 h-3 w-3 fill-current" />
            </span>
            <h2 id="section-featured-models" className="truncate text-base font-bold text-[var(--foreground)] sm:text-xl">
              Modelos ({filteredModels.length})
            </h2>
          </div>

          <Link
            href="/catalog"
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-xs font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline sm:text-sm"
          >
            Ver catálogo
          </Link>
        </div>

        {filteredModels.length === 0 && filteredDemos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center">
            <p className="text-sm text-[var(--muted-foreground)]">
              Nenhuma simulação encontrada para os filtros selecionados.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredModels.length > 0 && (
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                {filteredModels.map((model, index) => (
                  <EmeraldModelCard
                    key={model.modelId}
                    item={model}
                    kindBadge="Modelo V1"
                    dataAttrName="model"
                    priorityImage={index < 2}
                  />
                ))}
              </div>
            )}

            {filteredDemos.length > 0 && (
              <section aria-labelledby="section-isolated-demos" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="section-isolated-demos" className="text-sm font-bold text-[var(--foreground)] sm:text-base">
                    Demonstrações Visuais Isoladas ({filteredDemos.length})
                  </h3>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    Interação local isolada · Sem ledger ou RNG
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                  {filteredDemos.map((demo) => (
                    <EmeraldModelCard
                      key={demo.id}
                      item={demo}
                      kindBadge="Demo Visual"
                      dataAttrName="demo"
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </section>

      <MobileFilterSheet
        id="home-filter-sheet"
        open={filterSheetOpen}
        title="Filtrar simulações"
        summaryText={`${filteredModels.length} ${filteredModels.length === 1 ? "modelo exibido" : "modelos exibidos"}`}
        inertTargetId="cz-app-shell"
        returnFocusRef={filterBtnRef}
        onClose={() => setFilterSheetOpen(false)}
        onClear={clearFilters}
        onApply={() => setFilterSheetOpen(false)}
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Categoria
            </p>
            <div className="grid grid-cols-2 gap-2">
              {EMERALD_CATEGORY_FILTERS.map((item) => {
                const active = category === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(item.key)}
                    className={cn(
                      "min-h-11 rounded-lg border px-3 text-left text-sm font-semibold",
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Ordenação
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "default" as const, label: "Padrão" },
                { id: "az" as const, label: "A–Z" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={sortOrder === opt.id}
                  onClick={() => setSortOrder(opt.id)}
                  className={cn(
                    "min-h-11 rounded-lg border px-3 text-sm font-semibold",
                    sortOrder === opt.id
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </MobileFilterSheet>
    </div>
  );
}
