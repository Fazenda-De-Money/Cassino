import type { EmeraldModelCardItem } from "@/components/catalog/EmeraldModelCard";
import { ARCADE_CATALOG_ITEMS } from "@/config/arcade-games";
import { EMERALD_SHOWCASE_MODELS } from "@/config/emerald-catalog-showcase";
import { ENGINE_GAMES } from "@/config/engine-games";
import { EXPERIMENTAL_VISUAL_DEMOS, toExperimentalDemoCardItem } from "@/config/experimental-demos";

export type ProductCatalogCategory = "all" | "featured" | "slots" | "classics" | "other";

export interface ProductCatalogItem extends EmeraldModelCardItem {
  productCategory: Exclude<ProductCatalogCategory, "all" | "featured">;
  isFeatured: boolean;
  featuredRank?: number;
}

export const PRODUCT_CATEGORY_FILTERS: ReadonlyArray<{
  key: ProductCatalogCategory;
  label: string;
}> = [
  { key: "all", label: "Todos" },
  { key: "featured", label: "Destaques" },
  { key: "slots", label: "Slots demonstrativos" },
  { key: "classics", label: "Mesa / Clássicos" },
  { key: "other", label: "Outros" },
];

interface EditorialCoverSpec {
  slug: string;
  has768: boolean;
  embeddedTitle: boolean;
  featuredRank?: number;
  title?: string;
  extraKeywords?: string;
}

const EDITORIAL_20A_COVER_MAP: Record<string, EditorialCoverSpec> = {
  "obsidian-bull": {
    slug: "touro-obsidiana",
    has768: true,
    embeddedTitle: false,
    featuredRank: 1,
    title: "Touro Obsidiana",
  },
  "jade-hare": {
    slug: "lebre-de-jade",
    has768: true,
    embeddedTitle: false,
    featuredRank: 2,
    title: "Lebre de Jade",
  },
  "guardian-lynx": {
    slug: "guardiao-lynx",
    has768: true,
    embeddedTitle: false,
    featuredRank: 3,
    title: "Guardião Lynx",
    extraKeywords: "Guardião Lince Guardiao Lince",
  },
  roulette_eu: {
    slug: "roleta",
    has768: true,
    embeddedTitle: false,
    featuredRank: 4,
    title: "Roleta Europeia",
  },
  dice: {
    slug: "dados",
    has768: true,
    embeddedTitle: false,
    featuredRank: 5,
    title: "Dados",
    extraKeywords: "Dado D6",
  },
  "imperial-tiger": {
    slug: "imperial-tiger",
    has768: true,
    embeddedTitle: false,
    featuredRank: 6,
    title: "Tigre Imperial",
    extraKeywords: "Tigre Imperial Fortune Tiger PG Soft",
  },
  "lunar-rabbit": {
    slug: "lunar-rabbit",
    has768: true,
    embeddedTitle: false,
    title: "Coelho Lunar",
    extraKeywords: "Coelho Lunar 3-4-3",
  },
  slots_3x1: {
    slug: "slots-3x1",
    has768: true,
    embeddedTitle: false,
    title: "Cilindros",
    extraKeywords: "Cilindros 3x1 slots",
  },
  coinflip: {
    slug: "coinflip",
    has768: true,
    embeddedTitle: false,
    title: "Cara ou Coroa",
  },
  plinko: {
    slug: "plinko",
    has768: true,
    embeddedTitle: false,
    title: "Pirâmide Plinko",
  },
  limbo: {
    slug: "limbo",
    has768: true,
    embeddedTitle: false,
    title: "Multiplicador Alvo",
  },
  mines: {
    slug: "mines",
    has768: true,
    embeddedTitle: false,
    title: "Mines Nobre",
    extraKeywords: "Mines Esmeralda",
  },
  wheel: {
    slug: "wheel",
    has768: true,
    embeddedTitle: false,
    title: "Roda Nobre",
    extraKeywords: "Roda Esmeralda",
  },
  crash: {
    slug: "crash",
    has768: true,
    embeddedTitle: false,
    title: "Trajetória Crash",
  },
  jackpot: {
    slug: "jackpot",
    has768: true,
    embeddedTitle: false,
    title: "Anel Jackpot",
  },
};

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

function applyEditorialCover(base: EmeraldModelCardItem): ProductCatalogItem {
  const spec = EDITORIAL_20A_COVER_MAP[base.id];
  const isFeatured = Boolean(spec?.featuredRank);
  if (!spec) {
    return {
      ...base,
      featured: false,
      productCategory: mapCategory(base.id),
      isFeatured: false,
    };
  }

  const folder = `/art/catalog/${spec.slug}`;
  const webpSrcSet = spec.has768
    ? `${folder}/240.webp 240w, ${folder}/480.webp 480w, ${folder}/768.webp 768w`
    : `${folder}/240.webp 240w, ${folder}/480.webp 480w`;

  return {
    ...base,
    title: spec.title ?? base.title,
    imageSrc: `${folder}/480.webp`,
    avifSrcSet: "",
    webpSrcSet,
    embeddedTitle: spec.embeddedTitle,
    coverWidth: 480,
    coverHeight: 600,
    searchKeywords: spec.extraKeywords ? `${base.searchKeywords} ${spec.extraKeywords}` : base.searchKeywords,
    featured: isFeatured,
    featuredRank: spec.featuredRank,
    productCategory: mapCategory(base.id),
    isFeatured,
  };
}

export const PRODUCT_CATALOG_ITEMS: readonly ProductCatalogItem[] = [
  // Demo "crash" segue fora: isolado por AUDIT-A-CRIT-008 (o Aviador Esmeralda cobre o gênero).
  ...ENGINE_GAMES.map(applyEditorialCover),
  ...ARCADE_CATALOG_ITEMS,
  ...EXPERIMENTAL_VISUAL_DEMOS.filter((demo) => demo.slug !== "crash")
    .map(toExperimentalDemoCardItem)
    .map(applyEditorialCover),
  ...EMERALD_SHOWCASE_MODELS.filter((model) => model.modelId !== "plinko").map((model) =>
    applyEditorialCover({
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
      featured: model.featured,
    }),
  ),
];

export const FEATURED_CATALOG_ITEMS: readonly ProductCatalogItem[] = PRODUCT_CATALOG_ITEMS.filter(
  (item) => item.isFeatured,
).sort((a, b) => (a.featuredRank ?? 99) - (b.featuredRank ?? 99));

export function parseProductCategory(raw: string | null): ProductCatalogCategory {
  if (raw === "featured" || raw === "slots" || raw === "classics" || raw === "other") {
    return raw;
  }
  return "all";
}

export function normalizeCatalogSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
