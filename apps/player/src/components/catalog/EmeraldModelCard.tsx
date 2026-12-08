"use client";

import type { ReactNode } from "react";
import { Heart } from "lucide-react";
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
  embeddedTitle?: boolean;
  coverWidth?: number;
  coverHeight?: number;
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
  dataAttrName?: "model" | "demo" | "game";
  priorityImage?: boolean;
  className?: string;
}

const CARD_IMAGE_SIZES =
  "(max-width: 389px) 46vw, (max-width: 767px) 31vw, (max-width: 1023px) 23vw, (max-width: 1279px) 18vw, 200px";

export function EmeraldModelCard({
  item,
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
      : dataAttrName === "game"
        ? { "data-game-card": item.id }
        : { "data-model-card": item.id };

  return (
    <article
      {...dataAttrs}
      className={cn(
        "group relative aspect-[4/5] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)] transition-[border-color,transform,box-shadow] duration-[var(--motion-micro,180ms)] ease-out hover:-translate-y-0.5 hover:border-[var(--accent-gold)] hover:shadow-[var(--elev-card-hover)] motion-reduce:transform-none motion-reduce:transition-none",
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={isFavorite}
        aria-label={isFavorite ? `Remover ${item.title} dos favoritos` : `Favoritar ${item.title}`}
        onClick={() => toggleFavorite(item.id)}
        className="absolute right-0.5 top-0.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ring)]"
      >
        <span
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors duration-[var(--motion-instant,120ms)]",
            isFavorite
              ? "border-[var(--accent-gold)] bg-[#0b1411]/90 text-[var(--accent-gold)]"
              : "border-white/25 bg-[#0b1411]/75 text-[#f5f7f4] group-hover:border-[var(--accent-gold)]/70",
          )}
        >
          <Heart
            aria-hidden="true"
            className={cn("h-4 w-4", isFavorite ? "fill-current" : undefined)}
          />
        </span>
      </button>

      <Link
        href={item.href}
        onClick={() => recordRecentGame(item.id)}
        className="relative block h-full w-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ring)]"
      >
        {item.previewSlot ?? (
          <picture>
            {item.avifSrcSet.length > 0 ? (
              <source type="image/avif" srcSet={item.avifSrcSet} sizes={CARD_IMAGE_SIZES} />
            ) : null}
            {item.webpSrcSet.length > 0 ? (
              <source type="image/webp" srcSet={item.webpSrcSet} sizes={CARD_IMAGE_SIZES} />
            ) : null}
            <img
              src={item.imageSrc}
              alt=""
              width={item.coverWidth ?? 480}
              height={item.coverHeight ?? 600}
              loading={priorityImage ? "eager" : "lazy"}
              fetchPriority={priorityImage ? "high" : "auto"}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          </picture>
        )}

        {item.embeddedTitle ? (
          <span className="sr-only">{item.title}</span>
        ) : (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0b1411] via-[#0b1411]/85 to-transparent px-3 pb-3 pt-10">
            <span className="block truncate text-[13px] font-bold leading-snug text-[#f5f7f4] sm:text-sm">
              {item.title}
            </span>
          </div>
        )}
      </Link>
    </article>
  );
}

export const GameCard = EmeraldModelCard;
