import type { EmeraldModelCardItem } from "@/components/catalog/EmeraldModelCard";
import { EMERALD_SHOWCASE_MODELS } from "@/config/emerald-catalog-showcase";
import { EXPERIMENTAL_VISUAL_DEMOS, toExperimentalDemoCardItem } from "@/config/experimental-demos";

export type ProductCatalogCategory = "all" | "featured" | "slots" | "classics" | "other";

export interface ProductCatalogItem extends EmeraldModelCardItem {
  productCategory: Exclude<ProductCatalogCategory, "all" | "featured">;
  isFeatured: boolean;
}

export const PRODUCT_CATEGORY_FILTERS: ReadonlyArray<{
  key: ProductCatalogCategory;
  label: string;
}> = [
  { key: "all", label: "Todos" },
  { key: "featured", label: "Destaques" },
  { key: "slots", label: "Slots Temáticos" },
  { key: "classics", label: "Clássicos" },
  { key: "other", label: "Outros" },
];

const FEATURED_IDS = new Set([
  "guardian-lynx",
  "jade-hare",
  "obsidian-bull",
  "imperial-tiger",
  "lunar-rabbit",
  "roulette_eu",
  "slots_3x1",
  "dice",
]);

function mapCategory(id: string): Exclude<ProductCatalogCategory, "all" | "featured"> {
  if (
    id === "slots_3x1" ||
    id === "obsidian-bull" ||
    id === "guardian-lynx" ||
    id === "jade-hare" ||
    id === "lunar-rabbit" ||
    id === "imperial-tiger"
  ) {
    return "slots";
  }
  if (id === "roulette_eu" || id === "dice" || id === "coinflip") {
    return "classics";
  }
  return "other";
}

export const PRODUCT_CATALOG_ITEMS: readonly ProductCatalogItem[] = [
  ...EXPERIMENTAL_VISUAL_DEMOS.map(toExperimentalDemoCardItem).map((demo) => ({
    ...demo,
    featured: FEATURED_IDS.has(demo.id),
    productCategory: mapCategory(demo.id),
    isFeatured: FEATURED_IDS.has(demo.id),
  })),
  ...EMERALD_SHOWCASE_MODELS.map((model) => ({
    id: model.modelId,
    title: model.title,
    categoryLabel: model.categoryLabel,
    href: model.href,
    imageSrc: model.imageSrc,
    avifSrcSet: model.avifSrcSet,
    webpSrcSet: model.webpSrcSet,
    imageAlt: model.imageAlt,
    searchKeywords: `${model.title} ${model.subtitle} ${model.categoryLabel} ${model.modelId}`,
    availability: "available" as const,
    featured: FEATURED_IDS.has(model.modelId) || Boolean(model.featured),
    productCategory: mapCategory(model.modelId),
    isFeatured: FEATURED_IDS.has(model.modelId) || Boolean(model.featured),
  })),
];

export function parseProductCategory(raw: string | null): ProductCatalogCategory {
  if (raw === "featured" || raw === "slots" || raw === "classics" || raw === "other") {
    return raw;
  }
  return "all";
}

export function normalizeCatalogSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
