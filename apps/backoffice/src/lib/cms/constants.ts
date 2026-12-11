import { BRAND } from "@/config/brand";

/** Estados de uma versão de conteúdo (transições validadas em cms/service.ts). */
export const CONTENT_STATUSES = ["DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED", "ARCHIVED"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_TYPES = [
  "banner",
  "notice",
  "info_text",
  "help_article",
  "footer",
  "institutional",
  "category",
  "cover",
  "brand",
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

/** Demos autorizadas (espelho das 15 linhas AVAILABLE_DEMO de backoffice/catalog; teste garante a paridade). */
export const AUTHORIZED_DEMO_ROUTES = [
  "/demos/obsidian-bull",
  "/demos/imperial-tiger",
  "/demos/jade-hare",
  "/demos/guardian-lynx",
  "/demos/lunar-rabbit",
  "/jogos/aviador-esmeralda",
  "/simulation/coinflip",
  "/simulation/dice",
  "/simulation/roulette_eu",
  "/simulation/slots_3x1",
  "/simulation/plinko",
  "/simulation/limbo",
  "/demos/mines",
  "/demos/wheel",
  "/demos/jackpot",
] as const;

const BRAND_COLORS = [...new Set(Object.values(BRAND.palette))] as [string, ...string[]];
const BRAND_ASSET_KEYS = Object.keys(BRAND.assets) as [keyof typeof BRAND.assets, ...(keyof typeof BRAND.assets)[]];
export const AUTHORIZED_BRAND = { tradeName: BRAND.name, assets: BRAND.assets, colors: BRAND_COLORS, assetKeys: BRAND_ASSET_KEYS };
