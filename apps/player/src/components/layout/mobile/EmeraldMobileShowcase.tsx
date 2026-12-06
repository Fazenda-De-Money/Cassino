"use client";

import { Coins, Dices, Disc, LayoutGrid, Play, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { MobileFilterSheet } from "./MobileFilterSheet";
import {
  EMERALD_CATEGORY_ITEMS,
  EMERALD_MOBILE_MODELS,
  type EmeraldCategoryKey,
  type EmeraldDynamicKey,
  type EmeraldMobileModel,
} from "./emerald-mobile-data";

export interface EmeraldMobileShowcaseProps {
  category: EmeraldCategoryKey;
  onCategoryChange: (cat: EmeraldCategoryKey) => void;
  inertTargetId?: string;
}

function EmeraldModelCard({
  model,
  featured = false,
}: {
  model: EmeraldMobileModel;
  featured?: boolean;
}) {
  return (
    <Link
      href={`/mobile-shell-preview/stage/${model.modelId}`}
      data-model-card={model.modelId}
      className="cz-card-link cz-touch-control group flex min-h-11 flex-col gap-2 rounded-[10px] transition-transform duration-100 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
    >
      <div className="relative aspect-[16/10] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--card)] min-[360px]:aspect-[4/3] md:aspect-[16/10] lg:h-[214px] lg:aspect-auto">
        <picture>
          <source
            type="image/avif"
            srcSet={model.avifSrcSet}
            sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 340px"
          />
          <source
            type="image/webp"
            srcSet={model.webpSrcSet}
            sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 340px"
          />
          <img
            src={model.imageSrc}
            alt={model.imageAlt}
            width={768}
            height={768}
            loading={featured ? "eager" : "lazy"}
            decoding="async"
            className="cz-card-media-img h-full w-full object-cover motion-reduce:transition-none"
          />
        </picture>
        {featured ? (
          <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-[#181a22]/90 px-2.5 py-1 text-xs font-bold text-[#e5b54d]">
            Destaque
          </span>
        ) : null}
        <div
          aria-hidden="true"
          className="cz-card-hover-overlay absolute inset-0 grid place-items-center bg-[#101218]/65 motion-reduce:transition-none"
        >
          <span className="inline-flex min-h-11 items-center rounded-md bg-[#16b364] px-5 text-sm font-bold text-[#07190f]">
            Simular
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-0.5 px-0.5">
        <strong className="text-[15px] font-bold leading-snug text-[var(--foreground)]">
          {model.title}
        </strong>
        <span className="text-[13px] text-[var(--muted-foreground)]">{model.subtitle}</span>
      </div>
    </Link>
  );
}

/** Vitrine mobile/tablet Esmeralda Clássica fiel à Proposta A do T3 (4 modelos congelados + filtros). */
export function EmeraldMobileShowcase({
  category,
  onCategoryChange,
  inertTargetId,
}: EmeraldMobileShowcaseProps) {
  const [query, setQuery] = useState("");
  const [dynamicFilter, setDynamicFilter] = useState<EmeraldDynamicKey>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EMERALD_MOBILE_MODELS.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (dynamicFilter !== "all" && m.dynamicKind !== dynamicFilter) return false;
      if (q.length > 0 && !`${m.title} ${m.subtitle} ${m.categoryLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [query, category, dynamicFilter]);

  const activeFilterCount = (category !== "all" ? 1 : 0) + (dynamicFilter !== "all" ? 1 : 0);
  const useShowcaseGrid = filteredModels.length === 4 && filteredModels[0]?.featured;

  function clearFilters() {
    setQuery("");
    onCategoryChange("all");
    setDynamicFilter("all");
  }

  return (
    <>
      <div className="space-y-6 py-4 md:py-5">
        <section aria-label="Busca e filtros">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 lg:grid-cols-[minmax(0,1fr)_216px_216px] lg:gap-2.5">
            <label className="relative flex h-12 items-center rounded-md border border-[var(--border)] bg-[var(--card)] pl-10 pr-3 focus-within:border-[var(--ring)]">
              <span className="sr-only">Buscar simulação</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]"
              />
              <input
                id="preview-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar simulação"
                aria-label="Buscar simulação"
                className="h-full min-h-11 w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
              />
            </label>

            <Button
              ref={filterTriggerRef}
              variant="secondary"
              onClick={() => setFilterOpen(true)}
              className="cz-mobile-only h-12 min-h-12 min-w-[104px] border-[var(--border)] bg-[var(--popover)] px-3.5 text-[13px] font-bold uppercase tracking-[0.03em] lg:hidden"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{activeFilterCount > 0 ? `Filtros (${activeFilterCount})` : "Filtros"}</span>
              </span>
            </Button>

            <label className="hidden lg:block">
              <span className="sr-only">Filtrar por categoria</span>
              <select
                aria-label="Filtrar por categoria"
                value={category}
                onChange={(e) => onCategoryChange(e.target.value as EmeraldCategoryKey)}
                className="h-12 w-full cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-base font-bold text-[var(--foreground)]"
              >
                <option value="all">Por Categoria</option>
                <option value="roulette">Mesa Clássica</option>
                <option value="slots">Cilindros</option>
                <option value="dice">Dados</option>
                <option value="coinflip">Binomial</option>
                <option value="plinko">Pirâmide Plinko</option>
                <option value="limbo">Multiplicador Alvo</option>
              </select>
            </label>

            <label className="hidden lg:block">
              <span className="sr-only">Filtrar por dinâmica</span>
              <select
                aria-label="Filtrar por dinâmica"
                value={dynamicFilter}
                onChange={(e) => setDynamicFilter(e.target.value as EmeraldDynamicKey)}
                className="h-12 w-full cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-base font-bold text-[var(--foreground)]"
              >
                <option value="all">Por Dinâmica</option>
                <option value="pixi_webgl">Animação Avançada</option>
                <option value="svg_dom">Interação Direta</option>
              </select>
            </label>
          </div>
        </section>

        <section id="modelos" aria-labelledby="section-featured-models">
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]"
              >
                <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
              </span>
              <h2 id="section-featured-models" className="text-lg font-bold text-[var(--foreground)] md:text-xl">
                Simulações em Destaque{" "}
                <span className="text-sm font-medium text-[var(--muted-foreground)] md:text-[15px]">
                  ({filteredModels.length} {filteredModels.length === 1 ? "modelo" : "modelos"})
                </span>
              </h2>
            </div>

            <Link
              href="/catalog"
              className="inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold text-[var(--foreground)] hover:underline"
            >
              Ver todos
            </Link>
          </div>

          {filteredModels.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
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
          ) : useShowcaseGrid ? (
            <div className="grid grid-cols-1 gap-3.5 min-[360px]:grid-cols-2 md:gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
              {filteredModels.map((model, idx) => (
                <EmeraldModelCard key={model.modelId} model={model} featured={idx === 0 && Boolean(model.featured)} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 min-[360px]:grid-cols-2 lg:grid-cols-4">
              {filteredModels.map((model) => (
                <EmeraldModelCard key={model.modelId} model={model} featured={model.featured} />
              ))}
            </div>
          )}

          <div id="categorias" className="mt-5 grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4" aria-label="Categorias">
            <Link
              href="/simulation/roulette_eu"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
            >
              <Disc aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Roleta Europeia</span>
            </Link>
            <Link
              href="/simulation/slots_3x1"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
            >
              <LayoutGrid aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Cilindros 3×1</span>
            </Link>
            <Link
              href="/simulation/dice"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
            >
              <Dices aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Dado D6</span>
            </Link>
            <Link
              href="/simulation/coinflip"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
            >
              <Coins aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <span className="truncate">Cara ou Coroa</span>
            </Link>
          </div>
        </section>
      </div>

      <MobileFilterSheet
        id="emerald-mobile-filter-sheet"
        open={filterOpen}
        title="Filtros de Simulação"
        summaryText={`${filteredModels.length} ${filteredModels.length === 1 ? "modelo encontrado" : "modelos encontrados"}`}
        inertTargetId={inertTargetId}
        returnFocusRef={filterTriggerRef}
        onClose={() => setFilterOpen(false)}
        onClear={clearFilters}
        onApply={() => setFilterOpen(false)}
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Categoria
            </p>
            <div className="space-y-2">
              {EMERALD_CATEGORY_ITEMS.map((item) => {
                const selected = category === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onCategoryChange(item.key)}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between rounded-lg border px-3.5 text-sm font-bold",
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]",
                    )}
                  >
                    <span>{item.label}</span>
                    <span>({item.count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Dinâmica Visual
            </p>
            <div className="space-y-2">
              {[
                { key: "all" as const, label: "Todas as dinâmicas" },
                { key: "pixi_webgl" as const, label: "Animação Avançada" },
                { key: "svg_dom" as const, label: "Interação Direta" },
              ].map((opt) => {
                const selected = dynamicFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDynamicFilter(opt.key)}
                    className={cn(
                      "flex min-h-12 w-full items-center rounded-lg border px-3.5 text-sm font-bold",
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </MobileFilterSheet>
    </>
  );
}
