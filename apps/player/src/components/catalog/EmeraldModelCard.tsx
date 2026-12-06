import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  EMERALD_SHOWCASE_MODELS,
  type EmeraldShowcaseModel,
  type ShowcaseCategory,
} from "@/config/emerald-catalog-showcase";
import { cn } from "@/lib/cn";

export interface EmeraldCatalogCardItem {
  modelId: EmeraldShowcaseModel["modelId"];
  title: string;
  category: ShowcaseCategory;
  categoryLabel: string;
  href: EmeraldShowcaseModel["href"];
  imageSrc: string;
  avifSrcSet: string;
  webpSrcSet: string;
  imageAlt: string;
  searchKeywords: string;
  availability: "available";
  featured?: boolean;
  /** Slot opcional para previews visuais futuros entregues pelo Terminal 4 (10D.1). */
  previewSlot?: ReactNode;
}

export const EMERALD_CATALOG_CARDS: readonly EmeraldCatalogCardItem[] =
  EMERALD_SHOWCASE_MODELS.map((model) => ({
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
  item: EmeraldCatalogCardItem;
  actionLabel?: string;
  priorityImage?: boolean;
  className?: string;
}

/** Card compacto Esmeralda Clássica reutilizável (Home, Catálogo e futuros previews T4). */
export function EmeraldModelCard({
  item,
  actionLabel = "Abrir",
  priorityImage = false,
  className,
}: EmeraldModelCardProps) {
  return (
    <Link
      href={item.href}
      data-model-card={item.modelId}
      className={cn(
        "group flex h-full min-h-11 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-card)] transition-[border-color,transform,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--elev-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] motion-reduce:transform-none motion-reduce:transition-none",
        className,
      )}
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
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#12141b]/65 to-transparent"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5 sm:p-3.5">
        <div className="min-w-0">
          <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--primary)]">
            {item.categoryLabel}
          </span>
          <strong className="mt-0.5 block truncate text-sm font-bold leading-snug text-[var(--foreground)] sm:text-base">
            {item.title}
          </strong>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] sm:text-[13px]">
          <span>{actionLabel}</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </span>
      </div>
    </Link>
  );
}
