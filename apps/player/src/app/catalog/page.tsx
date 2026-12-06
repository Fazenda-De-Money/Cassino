"use client";

import { useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EMERALD_CATALOG_CARDS, EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { MobileFilterSheet } from "@/components/layout/mobile";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  EMERALD_CATEGORY_FILTERS,
  type ShowcaseCategory,
} from "@/config/emerald-catalog-showcase";
import { playerFetch } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import type { CatalogResponsePayload } from "@/lib/server/game-engine-contracts";

type SortOrder = "default" | "az" | "za";

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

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
  initialCategory,
  initialSort,
}: {
  initialQuery: string;
  initialCategory: "all" | ShowcaseCategory;
  initialSort: SortOrder;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [query, setQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ShowcaseCategory>(initialCategory);
  const [sortOrder, setSortOrder] = useState<SortOrder>(initialSort);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeDesktopCatalogMq, getDesktopCatalogMqSnapshot, () => false);

  const { data } = useQuery({
    queryKey: ["catalog"],
    queryFn: () => playerFetch<CatalogResponsePayload>("/api/catalog"),
    retry: false,
  });

  function syncUrl(nextQ: string, nextCat: "all" | ShowcaseCategory, nextSort: SortOrder) {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextCat !== "all") params.set("category", nextCat);
    if (nextSort !== "default") params.set("sort", nextSort);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function clearFilters() {
    setQuery("");
    setCategoryFilter("all");
    setSortOrder("default");
    syncUrl("", "all", "default");
  }

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim());
    const list = EMERALD_CATALOG_CARDS.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (q.length > 0 && !normalizeText(item.searchKeywords).includes(q)) return false;
      return true;
    });
    if (sortOrder === "az") return [...list].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    if (sortOrder === "za") return [...list].sort((a, b) => b.title.localeCompare(a.title, "pt-BR"));
    return list;
  }, [query, categoryFilter, sortOrder]);

  const activeFilterCount = (categoryFilter !== "all" ? 1 : 0) + (sortOrder !== "default" ? 1 : 0);

  return (
    <div className="space-y-4">
      <section aria-label="Busca e filtros do catálogo" className="space-y-2.5">
        <div className="flex items-center gap-2">
          <label className="relative flex h-12 min-w-0 flex-1 items-center rounded-md border border-[var(--border)] bg-[var(--card)] pl-10 pr-3 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar modelo ou regra</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                syncUrl(e.target.value, categoryFilter, sortOrder);
              }}
              placeholder="Buscar no catálogo"
              aria-label="Buscar modelo ou regra"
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
          ) : (
            <label className="block">
              <span className="sr-only">Ordenar simulações</span>
              <select
                aria-label="Ordenar simulações"
                value={sortOrder}
                onChange={(e) => {
                  const next = e.target.value as SortOrder;
                  setSortOrder(next);
                  syncUrl(query, categoryFilter, next);
                }}
                className="h-12 cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)]"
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
          {EMERALD_CATEGORY_FILTERS.map((tab) => {
            const active = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategoryFilter(tab.key);
                  syncUrl(query, tab.key, sortOrder);
                }}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors duration-150 sm:px-3.5 sm:text-sm",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum modelo corresponde aos filtros"
          description="Ajuste a busca ou restaure as categorias do catálogo congelado."
          action={
            <Button variant="primary" onClick={clearFilters}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {filtered.map((item, idx) => (
            <EmeraldModelCard key={item.modelId} item={item} priorityImage={idx < 2} />
          ))}
        </div>
      )}

      <section
        aria-label="Proveniência do catálogo"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-xs text-[var(--muted-foreground)]"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span>Catálogo V1 congelado (4 modelos) · Créditos fictícios FCRED · Sem dinheiro real.</span>
        </span>
        {data ? (
          <div data-engine-status={data.engineStatus}>
            <ConnectivityBadge
              status={data.engineStatus}
              label={data.engineStatus === "LIVE_GAME_ENGINE" ? "LIVE_READ_ONLY" : "SYNTHETIC_FIXTURE"}
            />
          </div>
        ) : (
          <ConnectivityBadge status="SYNTHETIC_FIXTURE" label="CATALOG_V1" />
        )}
      </section>

      <MobileFilterSheet
        id="catalog-filter-sheet"
        open={filterSheetOpen}
        title="Filtrar catálogo"
        summaryText={`${filtered.length} ${filtered.length === 1 ? "modelo exibido" : "modelos exibidos"}`}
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
              {EMERALD_CATEGORY_FILTERS.map((tab) => {
                const active = categoryFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCategoryFilter(tab.key);
                      syncUrl(query, tab.key, sortOrder);
                    }}
                    className={cn(
                      "min-h-11 rounded-lg border px-3 text-left text-sm font-semibold",
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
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
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "default" as const, label: "Padrão" },
                { id: "az" as const, label: "A–Z" },
                { id: "za" as const, label: "Z–A" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={sortOrder === opt.id}
                  onClick={() => {
                    setSortOrder(opt.id);
                    syncUrl(query, categoryFilter, opt.id);
                  }}
                  className={cn(
                    "min-h-11 rounded-lg border px-2 text-sm font-semibold",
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

function CatalogWithParams() {
  const searchParams = useSearchParams();
  const rawCat = searchParams.get("category");
  const rawSort = searchParams.get("sort");
  const initialCategory: "all" | ShowcaseCategory =
    rawCat === "roulette" || rawCat === "slots" || rawCat === "dice" || rawCat === "coinflip" ? rawCat : "all";
  const initialSort: SortOrder = rawSort === "az" || rawSort === "za" ? rawSort : "default";
  return (
    <CatalogView
      initialQuery={searchParams.get("q") ?? ""}
      initialCategory={initialCategory}
      initialSort={initialSort}
    />
  );
}

export default function CatalogPage() {
  return (
    <PlayerShell title="Catálogo" subtitle="Escolha uma simulação para abrir o palco." compactMainPadding showFooter>
      <Suspense fallback={<CatalogView initialQuery="" initialCategory="all" initialSort="default" />}>
        <CatalogWithParams />
      </Suspense>
    </PlayerShell>
  );
}
