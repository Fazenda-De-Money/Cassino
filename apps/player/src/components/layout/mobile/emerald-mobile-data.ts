import type { MobileNavGroup } from "./types";

export type EmeraldCategoryKey = "all" | "roulette" | "slots" | "dice" | "coinflip" | "plinko" | "limbo";
export type EmeraldDynamicKey = "all" | "pixi_webgl" | "svg_dom";

export interface EmeraldMobileModel {
  modelId: "roulette_eu" | "slots_3x1" | "dice" | "coinflip" | "plinko" | "limbo";
  title: string;
  subtitle: string;
  category: Exclude<EmeraldCategoryKey, "all">;
  categoryLabel: string;
  dynamicKind: Exclude<EmeraldDynamicKey, "all">;
  imageSrc: string;
  avifSrcSet: string;
  webpSrcSet: string;
  imageAlt: string;
  href:
    | "/simulation/roulette_eu"
    | "/simulation/slots_3x1"
    | "/simulation/dice"
    | "/simulation/coinflip"
    | "/simulation/plinko"
    | "/simulation/limbo";
  featured?: boolean;
}

/** Catálogo ilustrativo fiel aos 4 modelos congelados de CATALOG_V1 / PRESENTATION_V1. */
export const EMERALD_MOBILE_MODELS: readonly EmeraldMobileModel[] = [
  {
    modelId: "roulette_eu",
    title: "Roleta Europeia",
    subtitle: "Mesa Clássica · 37 Casas",
    category: "roulette",
    categoryLabel: "Mesa Clássica",
    dynamicKind: "pixi_webgl",
    imageSrc: "/art/emerald/model-roulette.jpg",
    avifSrcSet: "/art/emerald/opt/model-roulette-480.avif 480w, /art/emerald/opt/model-roulette-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-roulette-480.webp 480w, /art/emerald/opt/model-roulette-768.webp 768w",
    imageAlt: "Roleta Europeia em nogueira e latão",
    href: "/simulation/roulette_eu",
    featured: true,
  },
  {
    modelId: "slots_3x1",
    title: "Cilindros 3×1",
    subtitle: "Clássico · 3 Rolos",
    category: "slots",
    categoryLabel: "Cilindros",
    dynamicKind: "pixi_webgl",
    imageSrc: "/art/emerald/model-slots.jpg",
    avifSrcSet: "/art/emerald/opt/model-slots-480.avif 480w, /art/emerald/opt/model-slots-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-slots-480.webp 480w, /art/emerald/opt/model-slots-768.webp 768w",
    imageAlt: "Máquina mecânica de três cilindros com joias e sinos",
    href: "/simulation/slots_3x1",
  },
  {
    modelId: "dice",
    title: "Dado D6",
    subtitle: "Probabilidade · 6 Faces",
    category: "dice",
    categoryLabel: "Dados",
    dynamicKind: "svg_dom",
    imageSrc: "/art/emerald/model-dice.jpg",
    avifSrcSet: "/art/emerald/opt/model-dice-480.avif 480w, /art/emerald/opt/model-dice-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-dice-480.webp 480w, /art/emerald/opt/model-dice-768.webp 768w",
    imageAlt: "Dados translúcidos de obsidiana e cristal esmeralda",
    href: "/simulation/dice",
  },
  {
    modelId: "coinflip",
    title: "Cara ou Coroa",
    subtitle: "Binomial · 50 / 50",
    category: "coinflip",
    categoryLabel: "Binomial",
    dynamicKind: "svg_dom",
    imageSrc: "/art/emerald/model-coin.jpg",
    avifSrcSet: "/art/emerald/opt/model-coin-480.avif 480w, /art/emerald/opt/model-coin-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-coin-480.webp 480w, /art/emerald/opt/model-coin-768.webp 768w",
    imageAlt: "Moeda cerimonial em ouro escovado e grafite",
    href: "/simulation/coinflip",
  },
  {
    modelId: "plinko",
    title: "Pirâmide Plinko",
    subtitle: "Binomial · 8 Linhas",
    category: "plinko",
    categoryLabel: "Pirâmide Plinko",
    dynamicKind: "svg_dom",
    imageSrc: "/art/emerald/model-plinko.jpg",
    avifSrcSet: "/art/emerald/opt/model-plinko-480.avif 480w, /art/emerald/opt/model-plinko-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-plinko-480.webp 480w, /art/emerald/opt/model-plinko-768.webp 768w",
    imageAlt: "Tabuleiro vertical de pinos em latão sobre painel esmeralda escuro",
    href: "/simulation/plinko",
  },
  {
    modelId: "limbo",
    title: "Multiplicador Alvo",
    subtitle: "Pareto Discreta · Alvos",
    category: "limbo",
    categoryLabel: "Multiplicador Alvo",
    dynamicKind: "svg_dom",
    imageSrc: "/art/emerald/model-limbo.jpg",
    avifSrcSet: "/art/emerald/opt/model-limbo-480.avif 480w, /art/emerald/opt/model-limbo-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-limbo-480.webp 480w, /art/emerald/opt/model-limbo-768.webp 768w",
    imageAlt: "Mostrador semicircular dourado de multiplicador alvo sobre grafite",
    href: "/simulation/limbo",
  },
];

export const EMERALD_CATEGORY_ITEMS: ReadonlyArray<{
  key: EmeraldCategoryKey;
  label: string;
  count: number;
}> = [
  { key: "all", label: "Explorar", count: 6 },
  { key: "roulette", label: "Mesa Clássica", count: 1 },
  { key: "slots", label: "Cilindros", count: 1 },
  { key: "dice", label: "Dados", count: 1 },
  { key: "coinflip", label: "Binomial", count: 1 },
  { key: "plinko", label: "Pirâmide Plinko", count: 1 },
  { key: "limbo", label: "Multiplicador Alvo", count: 1 },
];

export const EMERALD_DESKTOP_NAV_ITEMS: ReadonlyArray<{
  id: string;
  href: string;
  label: string;
  shortLabel: string;
}> = [
  { id: "explore", href: "/", label: "Explorar", shortLabel: "Explorar" },
  { id: "catalog", href: "/catalog", label: "Simulações", shortLabel: "Simulações" },
  { id: "roulette", href: "/simulation/roulette_eu", label: "Mesa Clássica", shortLabel: "Mesa" },
  { id: "slots", href: "/simulation/slots_3x1", label: "Cilindros", shortLabel: "Cilindros" },
  { id: "dice", href: "/simulation/dice", label: "Dados", shortLabel: "Dados" },
  { id: "studio", href: "/simulation", label: "Estúdio", shortLabel: "Estúdio" },
  { id: "wallet", href: "/wallet", label: "Carteira FCRED", shortLabel: "Carteira" },
];

export const EMERALD_NAV_GROUPS: MobileNavGroup[] = [
  {
    id: "simulations",
    heading: "Simulações",
    items: [
      { id: "explore", href: "#main-content", label: "Explorar", shortLabel: "Explorar" },
      { id: "catalog", href: "#modelos", label: "Simulações", shortLabel: "Simulações" },
      { id: "roulette", href: "/simulation/roulette_eu", label: "Mesa Clássica", shortLabel: "Mesa" },
      { id: "slots", href: "/simulation/slots_3x1", label: "Cilindros 3×1", shortLabel: "Cilindros" },
      { id: "dice", href: "/simulation/dice", label: "Dado D6", shortLabel: "Dados" },
      { id: "coinflip", href: "/simulation/coinflip", label: "Cara ou Coroa", shortLabel: "Binomial" },
      { id: "plinko", href: "/simulation/plinko", label: "Pirâmide Plinko", shortLabel: "Plinko" },
      { id: "limbo", href: "/simulation/limbo", label: "Multiplicador Alvo", shortLabel: "Alvo" },
    ],
  },
  {
    id: "transparency",
    heading: "Conta & Transparência",
    items: [
      { id: "rules", href: "/verification", label: "Regras Probabilísticas", shortLabel: "Regras" },
      { id: "wallet", href: "/wallet", label: "Carteira FCRED", shortLabel: "Carteira" },
      { id: "help", href: "/help", label: "Central Educacional", shortLabel: "Ajuda" },
    ],
  },
];
