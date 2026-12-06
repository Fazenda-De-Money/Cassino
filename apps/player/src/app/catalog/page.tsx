"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { EMERALD_SHOWCASE_MODELS } from "@/config/emerald-catalog-showcase";
import { playerFetch } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import type { CatalogModelView, CatalogResponsePayload } from "@/lib/server/game-engine-contracts";

type SortOrder = "az" | "za" | "category";

const CATEGORY_TABS: ReadonlyArray<{
  key: "all" | CatalogModelView["category"];
  label: string;
}> = [
  { key: "all", label: "Todos" },
  { key: "roulette", label: "Mesa Clássica" },
  { key: "slots", label: "Cilindros" },
  { key: "dice", label: "Dados" },
  { key: "coinflip", label: "Binomial" },
];

function CatalogCardSkeletonGrid() {
  return (
    <div className="grid gap-5 md:grid-cols-2" aria-label="Carregando modelos">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)]"
        >
          <Skeleton className="h-[214px] w-full rounded-none" />
          <div className="space-y-3 p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-10 w-full" />
            <div className="flex gap-3 pt-2">
              <Skeleton className="h-11 w-32" />
              <Skeleton className="h-11 w-36" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function getShowcaseVisual(entry: CatalogModelView) {
  return EMERALD_SHOWCASE_MODELS.find((m) => m.modelId === entry.model.id);
}

function CatalogContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [categoryFilter, setCategoryFilter] = useState<string>(() => searchParams.get("category") ?? "all");
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => {
    const raw = searchParams.get("sort");
    return raw === "za" || raw === "category" ? raw : "az";
  });
  const [fallbackIds, setFallbackIds] = useState<Record<string, boolean>>({});

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["catalog"],
    queryFn: () => playerFetch<CatalogResponsePayload>("/api/catalog"),
  });

  function syncUrl(nextQ: string, nextCat: string, nextSort: SortOrder) {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextCat !== "all") params.set("category", nextCat);
    if (nextSort !== "az") params.set("sort", nextSort);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function handleQueryChange(nextQ: string) {
    setQuery(nextQ);
    syncUrl(nextQ, categoryFilter, sortOrder);
  }

  function handleCategoryChange(nextCat: string) {
    setCategoryFilter(nextCat);
    syncUrl(query, nextCat, sortOrder);
  }

  function handleSortChange(nextSort: SortOrder) {
    setSortOrder(nextSort);
    syncUrl(query, categoryFilter, nextSort);
  }

  function clearFilters() {
    setQuery("");
    setCategoryFilter("all");
    setSortOrder("az");
    syncUrl("", "all", "az");
  }

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim());
    const list = (data?.models ?? []).filter((entry) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) return false;
      if (q.length > 0) {
        const visual = getShowcaseVisual(entry);
        const hay = normalizeText(
          `${entry.model.name} ${entry.model.id} ${entry.model.description} ${visual?.categoryLabel ?? ""}`,
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === "za") return b.model.name.localeCompare(a.model.name, "pt-BR");
      if (sortOrder === "category") return a.category.localeCompare(b.category, "pt-BR");
      return a.model.name.localeCompare(b.model.name, "pt-BR");
    });
  }, [data?.models, query, categoryFilter, sortOrder]);

  return (
    <div className="space-y-6">
      <section
        aria-label="Resumo e origem do catálogo"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-4 py-3 shadow-[var(--elev-1)]"
      >
        <div className="flex items-center gap-2.5 text-sm text-[var(--muted-foreground)]">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span>
            {data?.engineStatus === "LIVE_GAME_ENGINE"
              ? "Modelos experimentais ativos com regras probabilísticas verificáveis."
              : "Catálogo com especificações documentadas de laboratório (créditos fictícios FCRED, sem dinheiro real)."}
          </span>
        </div>
        {data ? (
          <div className="flex items-center gap-2" data-engine-status={data.engineStatus}>
            <ConnectivityBadge
              status={data.engineStatus}
              label={data.engineStatus === "LIVE_GAME_ENGINE" ? "Motor ativo" : "Modo offline documentado"}
            />
          </div>
        ) : null}
      </section>

      {error ? (
        <AlertBanner
          kind="error"
          title="Não foi possível carregar o catálogo"
          detail="Verifique os serviços locais e tente novamente sem perder os filtros."
        />
      ) : null}

      <section aria-label="Busca e filtros do catálogo" className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
          <label className="relative flex min-h-12 items-center rounded-md border border-[var(--border)] bg-[var(--card)] pl-10 pr-3.5 focus-within:border-[var(--ring)]">
            <span className="sr-only">Buscar modelo ou regra</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Nome ou modelo"
              aria-label="Buscar modelo ou regra"
              className="h-full min-h-11 w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="sr-only">Ordenar simulações</span>
            <select
              aria-label="Ordenar simulações"
              value={sortOrder}
              onChange={(e) => handleSortChange(e.target.value as SortOrder)}
              className="h-12 w-full cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)]"
            >
              <option value="az">Ordenar A–Z</option>
              <option value="za">Ordenar Z–A</option>
              <option value="category">Por categoria</option>
            </select>
          </label>

          {error ? (
            <Button variant="secondary" loading={isFetching} onClick={() => void refetch()}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              <span>Tentar novamente</span>
            </Button>
          ) : query || categoryFilter !== "all" ? (
            <Button variant="secondary" onClick={clearFilters}>
              Limpar filtros
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Categorias do catálogo">
          {CATEGORY_TABS.map((tab) => {
            const active = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => handleCategoryChange(tab.key)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors duration-150",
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

      {isLoading ? (
        <CatalogCardSkeletonGrid />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Nenhum modelo corresponde aos filtros"
          description="Ajuste a busca ou restaure todas as categorias do catálogo congelado (4 modelos)."
          action={
            <Button variant="primary" onClick={clearFilters}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((entry, idx) => {
            const visual = getShowcaseVisual(entry);
            const primaryMode = entry.model.modes[0];
            const showFallbackArt = fallbackIds[entry.model.id] || !visual;

            return (
              <article
                key={entry.model.id}
                data-catalog-card={entry.model.id}
                className="flex flex-col justify-between overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)] transition-[border-color,box-shadow] duration-150 hover:border-[var(--border-strong)] hover:shadow-[var(--elev-card-hover)]"
              >
                <div>
                  <div className="relative h-[214px] overflow-hidden bg-[var(--surface)]">
                    {!showFallbackArt && visual ? (
                      <picture>
                        <source
                          type="image/avif"
                          srcSet={visual.avifSrcSet}
                          sizes="(max-width: 767px) 100vw, 50vw"
                        />
                        <source
                          type="image/webp"
                          srcSet={visual.webpSrcSet}
                          sizes="(max-width: 767px) 100vw, 50vw"
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={visual.imageSrc}
                          alt={visual.imageAlt}
                          width={768}
                          height={480}
                          loading={idx < 2 ? "eager" : "lazy"}
                          fetchPriority={idx === 0 ? "high" : "auto"}
                          decoding="async"
                          onError={() => setFallbackIds((prev) => ({ ...prev, [entry.model.id]: true }))}
                          className="h-full w-full object-cover"
                        />
                      </picture>
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#167c53]/30 to-[#181a22] px-6 text-center text-sm font-semibold text-[var(--muted-foreground)]">
                        Arte local ilustrada ({entry.model.id})
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#12141b]/75 to-transparent"
                    />
                    <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center rounded-full border border-[#16b364]/45 bg-[#12141b]/90 px-2.5 py-1 text-xs font-semibold text-[#6ee7a8]">
                        {visual?.categoryLabel ?? entry.category}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-white/15 bg-[#12141b]/90 px-2.5 py-1 text-xs font-medium text-[#d6dceb]">
                        {entry.model.version}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2" data-origin={entry.dataOrigin}>
                      <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                        {visual?.subtitle ?? entry.model.distribution_summary}
                      </span>
                      <ConnectivityBadge
                        status={entry.dataOrigin}
                        label={entry.dataOrigin === "LIVE_GAME_ENGINE" ? "Ao vivo" : "Referência documentada"}
                      />
                    </div>

                    <h2 className="text-lg font-bold leading-snug text-[var(--foreground)]">
                      {visual?.title ?? entry.model.name}
                    </h2>

                    <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--muted-foreground)]">
                      {entry.model.description}
                    </p>

                    <details className="border-t border-[var(--border-subtle)] pt-2 text-xs">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-[var(--foreground)] hover:text-[var(--primary)]">
                        <span>Detalhes matemáticos e verificação</span>
                        <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                      </summary>
                      <dl className="mt-2 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
                        <div>
                          <dt className="text-[var(--muted-foreground)]">Identificador</dt>
                          <dd className="font-mono font-semibold text-[var(--foreground)]">
                            {entry.model.id} · {entry.model.version}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--muted-foreground)]">RTP teórico</dt>
                          <dd className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                            {(primaryMode.theoretical_rtp * 100).toFixed(4)}%
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[var(--muted-foreground)]">Espaço amostral</dt>
                          <dd className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                            {entry.model.outcome_space_size.toLocaleString("pt-BR")} (σ={primaryMode.std_dev.toFixed(3)})
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[var(--muted-foreground)]">SpecDigest (SHA-256)</dt>
                          <dd className="mt-0.5 truncate font-mono text-[var(--muted-foreground)]">
                            {entry.model.spec_digest}
                          </dd>
                        </div>
                      </dl>
                      {entry.verificationHistory.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {entry.verificationHistory.map((run) => (
                            <Badge key={run.runId} tone={run.withinCi95 ? "success" : "warning"}>
                              {run.suite}: p={run.chiSquarePValue.toFixed(4)}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </details>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] px-5 py-4">
                  <Link
                    href={`/simulation/${entry.model.id}`}
                    className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
                  >
                    Abrir modelo
                  </Link>
                  <Link
                    href="/verification"
                    className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--popover)] px-4 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)]"
                  >
                    Verificar evidência
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function CatalogPage() {
  return (
    <PlayerShell
      title="Catálogo de Simulações"
      subtitle="Quatro modelos matemáticos congelados com regras documentadas e sem sorteio no cliente."
      showFooter
    >
      <Suspense fallback={<CatalogCardSkeletonGrid />}>
        <CatalogContent />
      </Suspense>
    </PlayerShell>
  );
}
