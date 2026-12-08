"use client";

import { Clock, Heart, Play, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { MobileFilterSheet } from "@/components/layout/mobile";
import {
  normalizeCatalogSearch,
  PRODUCT_CATALOG_ITEMS,
  PRODUCT_CATEGORY_FILTERS,
  type ProductCatalogCategory,
} from "@/config/product-catalog";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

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

export function EmeraldHomeShowcase() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ProductCatalogCategory>("all");
  const [sortOrder, setSortOrder] = useState<"default" | "az">("default");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeDesktopMq, getDesktopMqSnapshot, () => false);

  const favoriteIds = useUiStore((s) => s.favoriteIds);
  const recentGameIds = useUiStore((s) => s.recentGameIds);

  const favoriteItems = useMemo(
    () => PRODUCT_CATALOG_ITEMS.filter((item) => favoriteIds.includes(item.id)),
    [favoriteIds],
  );

  const recentItems = useMemo(
    () =>
      recentGameIds
        .map((id) => PRODUCT_CATALOG_ITEMS.find((item) => item.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentGameIds],
  );

  const filteredItems = useMemo(() => {
    const q = normalizeCatalogSearch(query.trim());
    const base = PRODUCT_CATALOG_ITEMS.filter((item) => {
      if (category === "featured" && !item.isFeatured) return false;
      if (category !== "all" && category !== "featured" && item.productCategory !== category) return false;
      if (q.length > 0 && !normalizeCatalogSearch(item.searchKeywords).includes(q)) return false;
      return true;
    });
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
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Busca e categorias de jogos">
        <div className="flex items-center gap-2">
          <label className="relative flex h-12 min-w-0 flex-1 items-center rounded-full border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar jogos</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar jogos e experiências..."
              aria-label="Buscar jogos"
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
              className="inline-flex h-12 min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Filtros</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[11px] font-bold text-[#07190f]">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        <div
          className="mt-3 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          role="group"
          aria-label="Categorias"
        >
          {PRODUCT_CATEGORY_FILTERS.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.key)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 sm:text-sm",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {favoriteItems.length > 0 && !query.trim() && category === "all" ? (
        <section aria-labelledby="home-favorites-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart aria-hidden="true" className="h-4 w-4 text-[var(--accent-gold)]" />
              <h2 id="home-favorites-heading" className="text-base font-bold text-[var(--foreground)] sm:text-lg">
                Seus Favoritos ({favoriteItems.length})
              </h2>
            </div>
            <Link
              href="/catalog?filter=favorites"
              className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Ver favoritos
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {favoriteItems.slice(0, 4).map((item) => (
              <EmeraldModelCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {recentItems.length > 0 && !query.trim() && category === "all" ? (
        <section aria-labelledby="home-recent-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <h2 id="home-recent-heading" className="text-base font-bold text-[var(--foreground)] sm:text-lg">
                Jogados Recentemente
              </h2>
            </div>
            <Link
              href="/catalog?filter=recent"
              className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Ver recentes
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {recentItems.slice(0, 4).map((item) => (
              <EmeraldModelCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      <section id="jogos" aria-labelledby="section-featured-games">
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--primary)] text-[#07190f]"
            >
              {category === "featured" ? (
                <Sparkles className="h-3.5 w-3.5" />
              ) : (
                <Play className="ml-0.5 h-3 w-3 fill-current" />
              )}
            </span>
            <h2 id="section-featured-games" className="truncate text-base font-bold text-[var(--foreground)] sm:text-xl">
              Jogos Disponíveis ({filteredItems.length})
            </h2>
          </div>

          <Link
            href="/catalog"
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
          >
            Ver catálogo completo
          </Link>
        </div>

        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center">
            <p className="text-sm text-[var(--muted-foreground)]">
              Nenhum jogo encontrado para os filtros aplicados.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[#07190f]"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {filteredItems.map((item, index) => (
              <EmeraldModelCard
                key={item.id}
                item={item}
                dataAttrName={item.id.includes("_") || item.id === "dice" || item.id === "coinflip" || item.id === "plinko" || item.id === "limbo" ? "model" : "demo"}
                priorityImage={index < 2}
              />
            ))}
          </div>
        )}
      </section>

      <MobileFilterSheet
        id="home-filter-sheet"
        open={filterSheetOpen}
        title="Filtrar jogos"
        summaryText={`${filteredItems.length} ${filteredItems.length === 1 ? "jogo exibido" : "jogos exibidos"}`}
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
              {PRODUCT_CATEGORY_FILTERS.map((item) => {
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
                        ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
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
                      ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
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
