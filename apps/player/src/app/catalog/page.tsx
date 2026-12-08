"use client";

import { Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { MobileFilterSheet } from "@/components/layout/mobile";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  normalizeCatalogSearch,
  parseProductCategory,
  PRODUCT_CATALOG_ITEMS,
  PRODUCT_CATEGORY_FILTERS,
  type ProductCatalogCategory,
} from "@/config/product-catalog";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

type SortOrder = "default" | "az" | "za";
type CatalogCollectionFilter = ProductCatalogCategory | "favorites" | "recent";

const CATALOG_TABS: ReadonlyArray<{ key: CatalogCollectionFilter; label: string }> = [
  ...PRODUCT_CATEGORY_FILTERS,
  { key: "favorites", label: "Favoritos" },
  { key: "recent", label: "Recentes" },
];

function subscribeDesktopCatalogMq(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getDesktopCatalogMqSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(min-width: 1024px)").matches;
}

function CatalogView({
  initialQuery,
  initialCollection,
  initialSort,
}: {
  initialQuery: string;
  initialCollection: CatalogCollectionFilter;
  initialSort: SortOrder;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [query, setQuery] = useState(initialQuery);
  const [collection, setCollection] = useState<CatalogCollectionFilter>(initialCollection);
  const [sortOrder, setSortOrder] = useState<SortOrder>(initialSort);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeDesktopCatalogMq, getDesktopCatalogMqSnapshot, () => false);

  const favoriteIds = useUiStore((s) => s.favoriteIds);
  const recentGameIds = useUiStore((s) => s.recentGameIds);

  function syncUrl(nextQ: string, nextCol: CatalogCollectionFilter, nextSort: SortOrder) {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextCol === "favorites" || nextCol === "recent") {
      params.set("filter", nextCol);
    } else if (nextCol !== "all") {
      params.set("category", nextCol);
    }
    if (nextSort !== "default") params.set("sort", nextSort);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function clearFilters() {
    setQuery("");
    setCollection("all");
    setSortOrder("default");
    syncUrl("", "all", "default");
  }

  const items = useMemo(() => {
    const q = normalizeCatalogSearch(query.trim());
    let base = [...PRODUCT_CATALOG_ITEMS];

    if (collection === "favorites") {
      base = base.filter((item) => favoriteIds.includes(item.id));
    } else if (collection === "recent") {
      base = recentGameIds
        .map((id) => base.find((item) => item.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
    } else if (collection === "featured") {
      base = base.filter((item) => item.isFeatured);
    } else if (collection !== "all") {
      base = base.filter((item) => item.productCategory === collection);
    }

    if (q.length > 0) {
      base = base.filter((item) => normalizeCatalogSearch(item.searchKeywords).includes(q));
    }

    if (sortOrder === "az") {
      base = [...base].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    } else if (sortOrder === "za") {
      base = [...base].sort((a, b) => b.title.localeCompare(a.title, "pt-BR"));
    }
    return base;
  }, [query, collection, sortOrder, favoriteIds, recentGameIds]);

  const activeFilterCount = (collection !== "all" ? 1 : 0) + (sortOrder !== "default" ? 1 : 0);

  return (
    <div className="space-y-4">
      <section aria-label="Busca e filtros do catálogo" className="space-y-2.5">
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
              onChange={(e) => {
                setQuery(e.target.value);
                syncUrl(e.target.value, collection, sortOrder);
              }}
              placeholder="Buscar no catálogo de jogos..."
              aria-label="Buscar jogos"
              className="h-full min-h-11 w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          {!isDesktop ? (
            <button
              ref={filterBtnRef}
              type="button"
              data-testid="catalog-filters-trigger"
              aria-expanded={filterSheetOpen}
              aria-controls="catalog-filter-sheet"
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
          ) : (
            <label className="block">
              <span className="sr-only">Ordenar jogos</span>
              <select
                aria-label="Ordenar jogos"
                value={sortOrder}
                onChange={(e) => {
                  const next = e.target.value as SortOrder;
                  setSortOrder(next);
                  syncUrl(query, collection, next);
                }}
                className="h-12 cursor-pointer rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)]"
              >
                <option value="default">Ordem padrão</option>
                <option value="az">Ordenar A–Z</option>
                <option value="za">Ordenar Z–A</option>
              </select>
            </label>
          )}
        </div>

        <div
          className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          role="group"
          aria-label="Categorias do catálogo"
        >
          {CATALOG_TABS.map((tab) => {
            const active = collection === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCollection(tab.key);
                  syncUrl(query, tab.key, sortOrder);
                }}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 sm:text-sm",
                  active
                    ? "border-[var(--pill-active-border)] bg-[var(--pill-active-bg)] text-[var(--pill-active-fg)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {items.length === 0 ? (
        <EmptyState
          title={
            collection === "favorites"
              ? "Nenhum jogo favoritado ainda"
              : collection === "recent"
                ? "Nenhum jogo acessado recentemente"
                : "Nenhum jogo encontrado"
          }
          description={
            collection === "favorites"
              ? "Toque no coração em qualquer card para salvar seus jogos preferidos."
              : "Ajuste a busca ou explore outras categorias disponíveis."
          }
          action={
            <Button variant="primary" onClick={clearFilters}>
              Ver todos os jogos
            </Button>
          }
        />
      ) : (
        <section aria-labelledby="catalog-grid-heading" className="space-y-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="catalog-grid-heading"
              className="font-[var(--font-display)] text-lg font-bold text-[var(--foreground)] sm:text-xl"
            >
              Experiências disponíveis
            </h2>
            <span className="text-xs font-semibold text-[var(--accent-gold)] sm:text-sm">
              {items.length} {items.length === 1 ? "título" : "títulos"}
            </span>
          </div>
          <div className="grid grid-cols-2 min-[390px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5 md:gap-4">
            {items.map((item, idx) => (
              <EmeraldModelCard key={item.id} item={item} priorityImage={idx < 3} />
            ))}
          </div>
        </section>
      )}

      <section
        aria-label="Aviso de homologação"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-xs text-[var(--muted-foreground)]"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span>Ambiente de homologação com créditos FCRED demonstrativos · Sem dinheiro real.</span>
        </span>
      </section>

      <MobileFilterSheet
        id="catalog-filter-sheet"
        open={filterSheetOpen}
        title="Filtrar catálogo"
        summaryText={`${items.length} ${items.length === 1 ? "jogo exibido" : "jogos exibidos"}`}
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
              {CATALOG_TABS.map((tab) => {
                const active = collection === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCollection(tab.key);
                      syncUrl(query, tab.key, sortOrder);
                    }}
                    className={cn(
                      "min-h-11 rounded-lg border px-3 text-left text-sm font-semibold",
                      active
                        ? "border-[var(--pill-active-border)] bg-[var(--pill-active-bg)] text-[var(--pill-active-fg)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]",
                    )}
                  >
                    {tab.label}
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
                  onClick={() => {
                    setSortOrder(opt.id);
                    syncUrl(query, collection, opt.id);
                  }}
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

function CatalogWithParams() {
  const searchParams = useSearchParams();
  const rawFilter = searchParams.get("filter");
  const rawSort = searchParams.get("sort");
  const initialCollection: CatalogCollectionFilter =
    rawFilter === "favorites" || rawFilter === "recent"
      ? rawFilter
      : parseProductCategory(searchParams.get("category"));
  const initialSort: SortOrder = rawSort === "az" || rawSort === "za" ? rawSort : "default";
  return (
    <CatalogView
      initialQuery={searchParams.get("q") ?? ""}
      initialCollection={initialCollection}
      initialSort={initialSort}
    />
  );
}

export default function CatalogPage() {
  return (
    <PlayerShell
      title="Jogos Esmeralda Bet"
      subtitle="Explore todas as experiências disponíveis em ambiente de homologação."
      compactMainPadding
      showFooter
    >
      <Suspense
        fallback={<CatalogView initialQuery="" initialCollection="all" initialSort="default" />}
      >
        <CatalogWithParams />
      </Suspense>
    </PlayerShell>
  );
}
