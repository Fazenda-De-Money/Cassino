import type { ProductCatalogCategory, ProductCatalogItem } from "@/config/product-catalog";

export type ArcadeGameSlug =
  | "plinko"
  | "lines"
  | "ways"
  | "cluster"
  | "scatter"
  | "parol-nights";

export type StakeMathGameId =
  | "0_0_lines"
  | "0_0_ways"
  | "0_0_cluster"
  | "0_0_scatter";

export interface ArcadeGameSpec {
  readonly id: `arcade-${ArcadeGameSlug}`;
  readonly slug: ArcadeGameSlug;
  readonly title: string;
  readonly categoryLabel: string;
  readonly productCategory: Exclude<ProductCatalogCategory, "all" | "featured">;
  readonly href: `/jogos/arcade/${ArcadeGameSlug}`;
  readonly imageSrc: `/art/arcade/${ArcadeGameSlug}.webp`;
  readonly imageAlt: string;
  readonly searchKeywords: string;
  readonly featuredRank: number;
  readonly sourceRepository: string;
  readonly governanceStatus: "LICENSE_BLOCKED";
  readonly mathGame?: StakeMathGameId;
  readonly queryString?: string;
}

export const ARCADE_GAMES: readonly ArcadeGameSpec[] = [
  {
    id: "arcade-plinko",
    slug: "plinko",
    title: "Plinko",
    categoryLabel: "Arcade · Física 2D",
    productCategory: "other",
    href: "/jogos/arcade/plinko",
    imageSrc: "/art/arcade/plinko.webp",
    imageAlt: "Plinko Esmeralda com pirâmide de pinos e multiplicadores",
    searchKeywords: "Plinko bola fisica piramide multiplicador arcade",
    featuredRank: 8,
    sourceRepository: "https://github.com/AnsonH/plinko-game.git",
    governanceStatus: "LICENSE_BLOCKED",
  },
  {
    id: "arcade-lines",
    slug: "lines",
    title: "Lines",
    categoryLabel: "Slot 5×3",
    productCategory: "slots",
    href: "/jogos/arcade/lines",
    imageSrc: "/art/arcade/lines.webp",
    imageAlt: "Lines Slot 5x3 em tema Esmeralda Clássica",
    searchKeywords: "Lines slot 5x3 linhas bonus freegame",
    featuredRank: 9,
    sourceRepository: "https://github.com/engineio/web-sdk.git",
    governanceStatus: "LICENSE_BLOCKED",
    mathGame: "0_0_lines",
  },
  {
    id: "arcade-ways",
    slug: "ways",
    title: "Ways",
    categoryLabel: "Slot Ways",
    productCategory: "slots",
    href: "/jogos/arcade/ways",
    imageSrc: "/art/arcade/ways.webp",
    imageAlt: "Ways Slot 5x3 caminhos premiados em tema Esmeralda Clássica",
    searchKeywords: "Ways slot 243 caminhos bonus freegame",
    featuredRank: 10,
    sourceRepository: "https://github.com/engineio/web-sdk.git",
    governanceStatus: "LICENSE_BLOCKED",
    mathGame: "0_0_ways",
  },
  {
    id: "arcade-cluster",
    slug: "cluster",
    title: "Cluster",
    categoryLabel: "Cluster Pays",
    productCategory: "slots",
    href: "/jogos/arcade/cluster",
    imageSrc: "/art/arcade/cluster.webp",
    imageAlt: "Cluster Pays com cascata e multiplicadores de posição",
    searchKeywords: "Cluster pays slot cascata multiplicador grade",
    featuredRank: 11,
    sourceRepository: "https://github.com/engineio/web-sdk.git",
    governanceStatus: "LICENSE_BLOCKED",
    mathGame: "0_0_cluster",
  },
  {
    id: "arcade-scatter",
    slug: "scatter",
    title: "Scatter Pays",
    categoryLabel: "Pay Anywhere",
    productCategory: "slots",
    href: "/jogos/arcade/scatter",
    imageSrc: "/art/arcade/scatter.webp",
    imageAlt: "Scatter Pays grade 6x5 pay-anywhere com cascata",
    searchKeywords: "Scatter pays slot 6x5 cascata pay anywhere",
    featuredRank: 12,
    sourceRepository: "https://github.com/engineio/web-sdk.git",
    governanceStatus: "LICENSE_BLOCKED",
    mathGame: "0_0_scatter",
  },
  {
    id: "arcade-parol-nights",
    slug: "parol-nights",
    title: "Parol Nights",
    categoryLabel: "40 Linhas · Hold & Win",
    productCategory: "slots",
    href: "/jogos/arcade/parol-nights",
    imageSrc: "/art/arcade/parol-nights.webp",
    imageAlt: "Parol Nights slot 5x3 com 40 linhas, Free Spins e Hold & Win",
    searchKeywords: "Parol Nights slot 40 linhas free spins hold win phaser",
    featuredRank: 13,
    sourceRepository: "https://github.com/minterwelon-dev/Parol-Nights--Slots-Game.git",
    governanceStatus: "LICENSE_BLOCKED",
    queryString: "clean=1",
  },
];

export const ARCADE_GAME_IDS: ReadonlySet<string> = new Set(ARCADE_GAMES.map((game) => game.id));

export type UnavailableArcadeCatalogItem = Omit<ProductCatalogItem, "availability"> & {
  availability: "unavailable";
};

export const ARCADE_CATALOG_ITEMS: readonly UnavailableArcadeCatalogItem[] = ARCADE_GAMES.map((game) => ({
  id: game.id,
  title: game.title,
  categoryLabel: game.categoryLabel,
  href: game.href,
  imageSrc: game.imageSrc,
  avifSrcSet: "",
  webpSrcSet: "",
  imageAlt: game.imageAlt,
  searchKeywords: game.searchKeywords,
  availability: "unavailable" as const,
  featured: false,
  embeddedTitle: false,
  coverWidth: 480,
  coverHeight: 600,
  productCategory: game.productCategory,
  isFeatured: false,
  featuredRank: game.featuredRank,
}));

export function findArcadeGameBySlug(slug: string): ArcadeGameSpec | undefined {
  return ARCADE_GAMES.find((game) => game.slug === slug);
}
