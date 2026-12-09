"use client";

import {
  Clock,
  Compass,
  Dices,
  Heart,
  Layers,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { MobileFilterSheet } from "@/components/layout/mobile";
import { ARCADE_GAME_IDS } from "@/config/arcade-games";
import { ENGINE_GAME_IDS } from "@/config/engine-games";
import {
  FEATURED_CATALOG_ITEMS,
  normalizeCatalogSearch,
  PRODUCT_CATALOG_ITEMS,
  PRODUCT_CATEGORY_FILTERS,
  type ProductCatalogCategory,
} from "@/config/product-catalog";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

const CATEGORY_ICONS: Record<ProductCatalogCategory, typeof LayoutGrid> = {
  all: LayoutGrid,
  featured: Sparkles,
  slots: Layers,
  classics: Dices,
  other: Compass,
};

const PORTRAIT_GRID_CLASS =
  "grid grid-cols-2 min-[390px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5 md:gap-4";

function getCardAttrKind(id: string): "model" | "demo" | "game" {
  if (ENGINE_GAME_IDS.has(id) || ARCADE_GAME_IDS.has(id)) return "game";
  if (id.includes("_") || id === "dice" || id === "coinflip" || id === "plinko" || id === "limbo") {
    return "model";
  }
  return "demo";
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

  const activeCategoryLabel =
    category === "all"
      ? "Todos os jogos"
      : (PRODUCT_CATEGORY_FILTERS.find((item) => item.key === category)?.label ?? "Todos os jogos");

  const isUnfiltered = !query.trim() && category === "all";
  const activeFilterCount = (category !== "all" ? 1 : 0) + (sortOrder !== "default" ? 1 : 0);

  function clearFilters() {
    setQuery("");
    setCategory("all");
    setSortOrder("default");
  }

  return (
    <div className="space-y-7 sm:space-y-9">
      <div
        className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]"
        role="group"
        aria-label="Categorias"
      >
        {PRODUCT_CATEGORY_FILTERS.map((item) => {
          const active = category === item.key;
          const Icon = CATEGORY_ICONS[item.key];
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(item.key)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-xs font-semibold transition-colors duration-150 sm:text-sm",
                active
                  ? "border-[var(--pill-active-border)] bg-[var(--pill-active-bg)] text-[var(--pill-active-fg)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
              )}
            >
              <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {isUnfiltered ? (
        <section id="destaques" aria-labelledby="section-featured-games" className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="section-featured-games"
              className="font-[var(--font-display)] text-xl font-bold tracking-[-0.015em] text-[var(--foreground)] sm:text-2xl"
            >
              Jogos em destaque
            </h2>
            <Link
              href="/catalog?category=featured"
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Ver todos
            </Link>
          </div>
          <div className={PORTRAIT_GRID_CLASS}>
            {FEATURED_CATALOG_ITEMS.map((item, index) => (
              <EmeraldModelCard
                key={item.id}
                item={item}
                dataAttrName={getCardAttrKind(item.id)}
                priorityImage={index < 3}
              />
            ))}
          </div>
        </section>
      ) : null}

      {favoriteItems.length > 0 && isUnfiltered ? (
        <section aria-labelledby="home-favorites-heading" className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart aria-hidden="true" className="h-4 w-4 text-[var(--accent-gold)]" />
              <h2
                id="home-favorites-heading"
                className="font-[var(--font-display)] text-lg font-bold text-[var(--foreground)] sm:text-xl"
              >
                Seus favoritos ({favoriteItems.length})
              </h2>
            </div>
            <Link
              href="/catalog?filter=favorites"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Ver todos
            </Link>
          </div>
          <div className={PORTRAIT_GRID_CLASS}>
            {favoriteItems.slice(0, 6).map((item) => (
              <EmeraldModelCard key={item.id} item={item} dataAttrName={getCardAttrKind(item.id)} />
            ))}
          </div>
        </section>
      ) : null}

      {recentItems.length > 0 && isUnfiltered ? (
        <section aria-labelledby="home-recent-heading" className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <h2
                id="home-recent-heading"
                className="font-[var(--font-display)] text-lg font-bold text-[var(--foreground)] sm:text-xl"
              >
                Jogados recentemente
              </h2>
            </div>
            <Link
              href="/catalog?filter=recent"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--primary)] hover:underline sm:text-sm"
            >
              Ver todos
            </Link>
          </div>
          <div className={PORTRAIT_GRID_CLASS}>
            {recentItems.slice(0, 6).map((item) => (
              <EmeraldModelCard key={item.id} item={item} dataAttrName={getCardAttrKind(item.id)} />
            ))}
          </div>
        </section>
      ) : null}

      <section id="jogos" aria-labelledby="section-all-games" className="space-y-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="section-all-games"
            className="font-[var(--font-display)] text-xl font-bold tracking-[-0.015em] text-[var(--foreground)] sm:text-2xl"
          >
            {activeCategoryLabel}
          </h2>
          <span className="shrink-0 text-xs font-semibold text-[var(--accent-gold)] sm:text-sm">
            {filteredItems.length} {filteredItems.length === 1 ? "título" : "títulos"}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <label className="relative flex h-11 min-w-0 flex-1 items-center rounded-xl border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 focus-within:border-[var(--ring)] sm:max-w-xs">
            <span className="sr-only">Buscar jogos</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar jogos"
              aria-label="Buscar jogos"
              className="h-full min-h-11 w-full bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          {isDesktop ? (
            <label className="block">
              <span className="sr-only">Ordenar jogos</span>
              <select
                aria-label="Ordenar jogos"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as "default" | "az")}
                className="h-11 cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm font-semibold text-[var(--foreground)] focus:border-[var(--ring)] focus:outline-none"
              >
                <option value="default">Ordem padrão</option>
                <option value="az">Nome A–Z</option>
              </select>
            </label>
          ) : (
            <button
              ref={filterBtnRef}
              type="button"
              data-testid="home-filters-trigger"
              aria-expanded={filterSheetOpen}
              aria-controls="home-filter-sheet"
              onClick={() => setFilterSheetOpen(true)}
              className="inline-flex h-11 min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--border-strong)]"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Filtros</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[11px] font-bold text-[#0b1411]">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          )}
        </div>

        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-center">
            <p className="text-sm text-[var(--muted-foreground)]">
              Nenhum jogo encontrado para os filtros aplicados.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-5 text-sm font-bold text-[#0b1411]"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className={PORTRAIT_GRID_CLASS}>
            {filteredItems.map((item) => (
              <EmeraldModelCard
                key={item.id}
                item={item}
                dataAttrName={getCardAttrKind(item.id)}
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
                        ? "border-[var(--pill-active-border)] bg-[var(--pill-active-bg)] text-[var(--pill-active-fg)]"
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
                { id: "default" as const, label: "Ordem padrão" },
                { id: "az" as const, label: "Nome A–Z" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={sortOrder === opt.id}
                  onClick={() => setSortOrder(opt.id)}
                  className={cn(
                    "min-h-11 rounded-lg border px-3 text-sm font-semibold",
                    sortOrder === opt.id
                      ? "border-[var(--pill-active-border)] bg-[var(--pill-active-bg)] text-[var(--pill-active-fg)]"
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
