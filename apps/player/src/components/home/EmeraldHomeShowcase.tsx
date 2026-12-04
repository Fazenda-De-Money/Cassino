"use client";

import { Coins, Dices, Disc, LayoutGrid, Play, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  EMERALD_CATEGORY_FILTERS,
  EMERALD_SHOWCASE_MODELS,
  type EmeraldShowcaseModel,
  type ShowcaseCategory,
  type ShowcaseDynamic,
} from "@/config/emerald-catalog-showcase";
import { cn } from "@/lib/cn";

function ModelCard({
  model,
  featured = false,
}: {
  model: EmeraldShowcaseModel;
  featured?: boolean;
}) {
  return (
    <Link
      href={model.href}
      data-model-card={model.modelId}
      className={cn(
        "group flex flex-col gap-2 rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]",
      )}
    >
      <div className="relative h-[214px] overflow-hidden rounded-[10px] bg-[var(--card)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={model.imageSrc}
          alt={model.imageAlt}
          className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        {featured ? (
          <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-[#181a22]/90 px-2.5 py-1 text-xs font-bold text-[#e5b54d]">
            Destaque
          </span>
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-[#101218]/65 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        >
          <span className="inline-flex min-h-11 items-center rounded-md bg-[#16b364] px-5 text-sm font-bold text-[#07190f]">
            Simular
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <strong className="text-[15px] font-bold leading-snug text-[var(--foreground)]">
          {model.title}
        </strong>
        <span className="text-[13px] text-[var(--muted-foreground)]">{model.subtitle}</span>
      </div>
    </Link>
  );
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Vitrine principal Esmeralda Clássica fiel à Proposta A com os 4 modelos congelados. */
export function EmeraldHomeShowcase() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | ShowcaseCategory>("all");
  const [dynamicFilter, setDynamicFilter] = useState<"all" | ShowcaseDynamic>("all");

  const filteredModels = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    return EMERALD_SHOWCASE_MODELS.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (dynamicFilter !== "all" && m.dynamicKind !== dynamicFilter) return false;
      if (
        q.length > 0 &&
        !normalizeSearchText(`${m.title} ${m.subtitle} ${m.categoryLabel} ${m.modelId}`).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [query, category, dynamicFilter]);

  const useAsymmetricGrid = filteredModels.length === 4 && filteredModels[0]?.featured;

  function clearFilters() {
    setQuery("");
    setCategory("all");
    setDynamicFilter("all");
  }

  return (
    <div className="space-y-6">
      <section aria-label="Busca e filtros">
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_216px_216px]">
          <label className="relative flex h-12 items-center rounded-md border border-[var(--border)] bg-[var(--card)] pl-10 pr-3.5 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar simulação</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar simulação"
              aria-label="Buscar simulação"
              className="h-full min-h-11 w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="sr-only">Filtrar por categoria</span>
            <select
              aria-label="Filtrar por categoria"
              value={category}
              onChange={(e) => setCategory(e.target.value as "all" | ShowcaseCategory)}
              className="h-12 w-full cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-[13px] font-bold uppercase tracking-[0.03em] text-[var(--foreground)]"
            >
              <option value="all">Por Categoria</option>
              <option value="roulette">Mesa Clássica</option>
              <option value="slots">Cilindros</option>
              <option value="dice">Dados</option>
              <option value="coinflip">Binomial</option>
            </select>
          </label>

          <label className="block">
            <span className="sr-only">Filtrar por dinâmica</span>
            <select
              aria-label="Filtrar por dinâmica"
              value={dynamicFilter}
              onChange={(e) => setDynamicFilter(e.target.value as "all" | ShowcaseDynamic)}
              className="h-12 w-full cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-[13px] font-bold uppercase tracking-[0.03em] text-[var(--foreground)]"
            >
              <option value="all">Por Dinâmica</option>
              <option value="pixi_webgl">Animação Avançada</option>
              <option value="svg_dom">Interação Direta</option>
            </select>
          </label>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-3" role="group" aria-label="Filtros rápidos">
          {EMERALD_CATEGORY_FILTERS.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.key)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md px-1.5 text-sm transition-colors duration-150",
                  active ? "font-semibold text-[var(--foreground)]" : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-grid h-[18px] w-[18px] place-items-center rounded border text-xs font-extrabold",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-transparent text-transparent",
                  )}
                >
                  ✓
                </span>
                <span>
                  {item.label} <small className="text-xs text-[var(--muted-foreground)]">({item.count})</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="modelos" aria-labelledby="section-featured-models">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-grid h-[30px] w-[30px] place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]"
            >
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            </span>
            <h2 id="section-featured-models" className="text-xl font-bold text-[var(--foreground)]">
              Simulações em Destaque{" "}
              <span className="text-[15px] font-medium text-[var(--muted-foreground)]">
                ({filteredModels.length} {filteredModels.length === 1 ? "modelo" : "modelos"})
              </span>
            </h2>
          </div>

          <Link
            href="/catalog"
            className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-[var(--foreground)] hover:underline"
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
        ) : useAsymmetricGrid ? (
          <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[310px_minmax(0,1fr)] min-[1180px]:grid-cols-[380px_minmax(0,1fr)]">
            <ModelCard model={filteredModels[0]} featured />
            <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-3">
              {filteredModels.slice(1).map((model) => (
                <ModelCard key={model.modelId} model={model} />
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
            {filteredModels.map((model) => (
              <ModelCard key={model.modelId} model={model} featured={model.featured} />
            ))}
          </div>
        )}

        <div id="categorias" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Categorias">
          <Link
            href="/simulation/roulette_eu"
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
          >
            <Disc aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Roleta Europeia</span>
          </Link>
          <Link
            href="/simulation/slots_3x1"
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
          >
            <LayoutGrid aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Cilindros 3×1</span>
          </Link>
          <Link
            href="/simulation/dice"
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
          >
            <Dices aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Dado D6</span>
          </Link>
          <Link
            href="/simulation/coinflip"
            className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
          >
            <Coins aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Cara ou Coroa</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
