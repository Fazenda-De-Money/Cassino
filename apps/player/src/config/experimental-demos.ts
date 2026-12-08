import type { EmeraldCatalogCardItem } from "@/components/catalog/EmeraldModelCard";

export type ExperimentalDemoSlug =
  | "obsidian-bull"
  | "guardian-lynx"
  | "jade-hare"
  | "lunar-rabbit"
  | "imperial-tiger"
  | "mines"
  | "wheel"
  | "crash"
  | "jackpot";

export interface ExperimentalDemoEntry {
  readonly slug: ExperimentalDemoSlug;
  readonly title: string;
  readonly categoryLabel: string;
  readonly href: `/demos/${ExperimentalDemoSlug}`;
  readonly imageSrc: string;
  readonly avifSrcSet: string;
  readonly webpSrcSet: string;
  readonly imageAlt: string;
  readonly searchKeywords: string;
}

/**
 * Registro visual separado para as 4 demonstrações isoladas (Missão 11C.1).
 * NÃO compõe CATALOG_V1 nem se conecta a RNG, ledger ou backend financeiro.
 */
export const EXPERIMENTAL_VISUAL_DEMOS: readonly ExperimentalDemoEntry[] = [
  {
    slug: "obsidian-bull",
    title: "Touro Obsidiana 3-4-3",
    categoryLabel: "Grade 3-4-3 · Rig 2D",
    href: "/demos/obsidian-bull",
    imageSrc: "/art/emerald/portfolio/card-obsidian-bull.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-obsidian-bull-480.avif 480w, /art/emerald/portfolio/opt/card-obsidian-bull-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-obsidian-bull-480.webp 480w, /art/emerald/portfolio/opt/card-obsidian-bull-768.webp 768w",
    imageAlt: "Guardião Touro Obsidiana em Ouro 24K no santuário esmeralda",
    searchKeywords: "Touro Obsidiana 3-4-3 Forja Dourada slots guardiao santuario",
  },
  {
    slug: "guardian-lynx",
    title: "Guardião Lince 3-4-3",
    categoryLabel: "Grade 3-4-3 · Respin",
    href: "/demos/guardian-lynx",
    imageSrc: "/art/emerald/portfolio/card-guardian-lynx.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-guardian-lynx-480.avif 480w, /art/emerald/portfolio/opt/card-guardian-lynx-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-guardian-lynx-480.webp 480w, /art/emerald/portfolio/opt/card-guardian-lynx-768.webp 768w",
    imageAlt: "Guardião Lince dourado entre cristais esmeralda no santuário",
    searchKeywords: "Guardiao Lince 3-4-3 slots cristal dourado respin",
  },
  {
    slug: "jade-hare",
    title: "Lebre de Jade 3-4-3",
    categoryLabel: "Grade 3-4-3 · Multiplicador",
    href: "/demos/jade-hare",
    imageSrc: "/art/emerald/portfolio/card-jade-hare.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-jade-hare-480.avif 480w, /art/emerald/portfolio/opt/card-jade-hare-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-jade-hare-480.webp 480w, /art/emerald/portfolio/opt/card-jade-hare-768.webp 768w",
    imageAlt: "Lebre de Jade esculpida em pedra preciosa com brilho dourado",
    searchKeywords: "Lebre de Jade 3-4-3 slots lua dourada multiplicador",
  },
  {
    slug: "lunar-rabbit",
    title: "Coelho Lunar 3-4-3",
    categoryLabel: "Grade 3-4-3 · Rig 2D",
    href: "/demos/lunar-rabbit",
    imageSrc: "/art/emerald/portfolio/card-lunar-rabbit.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-lunar-rabbit-480.avif 480w, /art/emerald/portfolio/opt/card-lunar-rabbit-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-lunar-rabbit-480.webp 480w, /art/emerald/portfolio/opt/card-lunar-rabbit-768.webp 768w",
    imageAlt: "Coelho Lunar no pagode noturno sob a lua cheia",
    searchKeywords: "Coelho Lunar 3-4-3 Fortune Rabbit Lua Dourada slots pagode",
  },
  {
    slug: "imperial-tiger",
    title: "Tigre Imperial 3×3",
    categoryLabel: "3×3 · Respin",
    href: "/demos/imperial-tiger",
    imageSrc: "/art/emerald/portfolio/card-imperial-tiger.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-imperial-tiger-480.avif 480w, /art/emerald/portfolio/opt/card-imperial-tiger-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-imperial-tiger-480.webp 480w, /art/emerald/portfolio/opt/card-imperial-tiger-768.webp 768w",
    imageAlt: "Tigre Imperial dourado com gema de jade diante do santuário iluminado",
    searchKeywords: "Tigre Imperial 3x3 Fortune Tiger Respin x10 slots cassino",
  },
  {
    slug: "mines",
    title: "Mines Esmeralda",
    categoryLabel: "Tabuleiro 5×5",
    href: "/demos/mines",
    imageSrc: "/art/emerald/portfolio/card-mines.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-mines-480.avif 480w, /art/emerald/portfolio/opt/card-mines-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-mines-480.webp 480w, /art/emerald/portfolio/opt/card-mines-768.webp 768w",
    imageAlt: "Tabuleiro isométrico esmeralda com gemas e esfera dourada",
    searchKeywords: "Mines Esmeralda Tabuleiro 5x5 gemas isolado visual",
  },
  {
    slug: "wheel",
    title: "Roda Esmeralda",
    categoryLabel: "Roda 12 Setores",
    href: "/demos/wheel",
    imageSrc: "/art/emerald/portfolio/card-wheel.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-wheel-480.avif 480w, /art/emerald/portfolio/opt/card-wheel-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-wheel-480.webp 480w, /art/emerald/portfolio/opt/card-wheel-768.webp 768w",
    imageAlt: "Roda mecânica em nogueira, esmeralda e ouro",
    searchKeywords: "Roda Esmeralda Wheel setores giro isolado visual",
  },
  {
    slug: "crash",
    title: "Trajetória Crash",
    categoryLabel: "Curva Visual",
    href: "/demos/crash",
    imageSrc: "/art/emerald/portfolio/card-crash.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-crash-480.avif 480w, /art/emerald/portfolio/opt/card-crash-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-crash-480.webp 480w, /art/emerald/portfolio/opt/card-crash-768.webp 768w",
    imageAlt: "Arco ascendente luminoso esmeralda e ouro sobre vidro escuro",
    searchKeywords: "Trajetória Crash curva parada fixa isolado visual",
  },
  {
    slug: "jackpot",
    title: "Anel Jackpot",
    categoryLabel: "Seleção Circular",
    href: "/demos/jackpot",
    imageSrc: "/art/emerald/portfolio/card-jackpot.jpg",
    avifSrcSet:
      "/art/emerald/portfolio/opt/card-jackpot-480.avif 480w, /art/emerald/portfolio/opt/card-jackpot-768.avif 768w",
    webpSrcSet:
      "/art/emerald/portfolio/opt/card-jackpot-480.webp 480w, /art/emerald/portfolio/opt/card-jackpot-768.webp 768w",
    imageAlt: "Anel prismático segmentado esmeralda, ouro e jade",
    searchKeywords: "Anel Jackpot seleção circular simbólica isolado visual",
  },
];

export function toExperimentalDemoCardItem(
  demo: ExperimentalDemoEntry,
): Omit<EmeraldCatalogCardItem, "modelId" | "category" | "href"> & {
  id: ExperimentalDemoSlug;
  href: `/demos/${ExperimentalDemoSlug}`;
  kind: "VISUAL_DEMO";
} {
  return {
    id: demo.slug,
    title: demo.title,
    categoryLabel: demo.categoryLabel,
    href: demo.href,
    imageSrc: demo.imageSrc,
    avifSrcSet: demo.avifSrcSet,
    webpSrcSet: demo.webpSrcSet,
    imageAlt: demo.imageAlt,
    searchKeywords: demo.searchKeywords,
    availability: "available",
    kind: "VISUAL_DEMO",
  };
}
