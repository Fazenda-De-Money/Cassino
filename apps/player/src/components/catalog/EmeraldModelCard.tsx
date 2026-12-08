"use client";

import type { ReactNode } from "react";
import { ArrowRight, Heart } from "lucide-react";
import Link from "next/link";
import {
  EMERALD_SHOWCASE_MODELS,
  type EmeraldShowcaseModel,
  type ShowcaseCategory,
} from "@/config/emerald-catalog-showcase";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

export interface EmeraldModelCardItem {
  id: string;
  title: string;
  categoryLabel: string;
  href: string;
  imageSrc: string;
  avifSrcSet: string;
  webpSrcSet: string;
  imageAlt: string;
  searchKeywords: string;
  availability: "available";
  featured?: boolean;
  previewSlot?: ReactNode;
}

export interface EmeraldCatalogCardItem extends EmeraldModelCardItem {
  modelId: EmeraldShowcaseModel["modelId"];
  category: ShowcaseCategory;
  href: EmeraldShowcaseModel["href"];
}

export const EMERALD_CATALOG_CARDS: readonly EmeraldCatalogCardItem[] =
  EMERALD_SHOWCASE_MODELS.map((model) => ({
    id: model.modelId,
    modelId: model.modelId,
    title: model.title,
    category: model.category,
    categoryLabel: model.categoryLabel,
    href: model.href,
    imageSrc: model.imageSrc,
    avifSrcSet: model.avifSrcSet,
    webpSrcSet: model.webpSrcSet,
    imageAlt: model.imageAlt,
    searchKeywords: `${model.title} ${model.subtitle} ${model.categoryLabel} ${model.modelId}`,
    availability: "available" as const,
    featured: model.featured,
  }));

export interface EmeraldModelCardProps {
  item: EmeraldModelCardItem;
  actionLabel?: string;
  kindBadge?: string;
  dataAttrName?: "model" | "demo";
  priorityImage?: boolean;
  className?: string;
}

export function EmeraldModelCard({
  item,
  actionLabel = "Jogar",
  dataAttrName = "model",
  priorityImage = false,
  className,
}: EmeraldModelCardProps) {
  const favoriteIds = useUiStore((s) => s.favoriteIds);
  const toggleFavorite = useUiStore((s) => s.toggleFavorite);
  const recordRecentGame = useUiStore((s) => s.recordRecentGame);
  const isFavorite = favoriteIds.includes(item.id);

  const dataAttrs =
    dataAttrName === "demo"
      ? { "data-demo-card": item.id }
      : { "data-model-card": item.id };

  return (
    <article
      {...dataAttrs}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)] transition-[border-color,transform,box-shadow] duration-[var(--motion-micro,180ms)] ease-out hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--elev-card-hover)] motion-reduce:transform-none motion-reduce:transition-none",
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={isFavorite}
        aria-label={isFavorite ? `Remover ${item.title} dos favoritos` : `Favoritar ${item.title}`}
        onClick={() => toggleFavorite(item.id)}
        className={cn(
          "absolute right-2 top-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors duration-[var(--motion-instant,120ms)]",
          isFavorite
            ? "border-[var(--accent-gold)] bg-[#0b1411]/85 text-[var(--accent-gold)]"
            : "border-white/20 bg-[#0b1411]/70 text-[#f5f7f4] hover:border-[var(--primary)] hover:text-[var(--primary)]",
        )}
      >
        <Heart
          aria-hidden="true"
          className={cn("h-4 w-4", isFavorite ? "fill-current" : undefined)}
        />
      </button>

      <Link
        href={item.href}
        onClick={() => recordRecentGame(item.id)}
        className="flex h-full min-h-11 flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface)]">
          {item.previewSlot ?? (
            <picture>
              <source
                type="image/avif"
                srcSet={item.avifSrcSet}
                sizes="(max-width: 359px) 92vw, (max-width: 1023px) 46vw, 24vw"
              />
              <source
                type="image/webp"
                srcSet={item.webpSrcSet}
                sizes="(max-width: 359px) 92vw, (max-width: 1023px) 46vw, 24vw"
              />
              <img
                src={item.imageSrc}
                alt={item.imageAlt}
                width={640}
                height={400}
                loading={priorityImage ? "eager" : "lazy"}
                fetchPriority={priorityImage ? "high" : "auto"}
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            </picture>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0b1411]/70 to-transparent"
          />
        </div>

        <div className="flex flex-1 flex-col justify-between gap-2 p-3 sm:p-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[11px] font-semibold text-[var(--primary)]">
              {item.categoryLabel}
            </span>
            <strong className="mt-0.5 block truncate text-sm font-bold leading-snug text-[var(--foreground)] sm:text-base">
              {item.title}
            </strong>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--muted-foreground)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true" />
              Disponível
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[var(--primary)] sm:text-[13px]">
              <span>{actionLabel}</span>
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export const GameCard = EmeraldModelCard;
