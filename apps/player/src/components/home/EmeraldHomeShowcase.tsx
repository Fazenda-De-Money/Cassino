"use client";

import { BarChart3, Play, Search, ShieldCheck, Wallet } from "lucide-react";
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
        "group flex h-full flex-col overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)] transition-[border-color,transform,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--elev-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] motion-reduce:transform-none motion-reduce:transition-none",
      )}
    >
      <div className="relative h-[214px] overflow-hidden bg-[var(--surface)]">
        <picture>
          <source
            type="image/avif"
            srcSet={model.avifSrcSet}
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 28vw"
          />
          <source
            type="image/webp"
            srcSet={model.webpSrcSet}
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 28vw"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={model.imageSrc}
            alt={model.imageAlt}
            width={768}
            height={480}
            loading={featured ? "eager" : "lazy"}
            fetchPriority={featured ? "high" : "auto"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        </picture>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#12141b]/70 to-transparent"
        />
        {featured ? (
          <span className="absolute left-3 top-3 rounded-full border border-[#e5b54d]/35 bg-[#181a22]/90 px-2.5 py-1 text-xs font-bold text-[#e5b54d]">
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

      <div className="flex flex-1 flex-col justify-between gap-1 p-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--primary)]">
            {model.categoryLabel}
          </span>
          <strong className="text-base font-bold leading-snug text-[var(--foreground)]">
            {model.title}
          </strong>
        </div>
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
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_220px]">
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

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtros rápidos">
          {EMERALD_CATEGORY_FILTERS.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.key)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors duration-150",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] font-semibold text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]",
                )}
              >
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
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]"
            >
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            </span>
            <h2 id="section-featured-models" className="text-lg font-bold text-[var(--foreground)] sm:text-xl">
              Simulações em Destaque{" "}
              <span className="whitespace-nowrap text-sm font-medium text-[var(--muted-foreground)] sm:text-[15px]">
                ({filteredModels.length} {filteredModels.length === 1 ? "modelo" : "modelos"})
              </span>
            </h2>
          </div>

          <Link
            href="/catalog"
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-sm font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline"
          >
            Ver todos
          </Link>
        </div>

        {filteredModels.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-8 text-center">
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
          <div className="grid grid-cols-1 items-stretch gap-[18px] sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
            {filteredModels.map((model, index) => (
              <ModelCard key={model.modelId} model={model} featured={index === 0} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
            {filteredModels.map((model) => (
              <ModelCard key={model.modelId} model={model} featured={model.featured} />
            ))}
          </div>
        )}

        <div id="transparencia" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Áreas de transparência e consulta">
          <Link
            href="/simulation"
            className="flex min-h-12 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--popover)]"
          >
            <BarChart3 aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>Estúdio Estatístico</span>
          </Link>
          <Link
            href="/verification"
            className="flex min-h-12 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--popover)]"
          >
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>Verificação de Rodadas</span>
          </Link>
          <Link
            href="/wallet"
            className="flex min-h-12 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--popover)]"
          >
            <Wallet aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>Carteira FCRED</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
