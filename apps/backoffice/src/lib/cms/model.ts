import { z } from "zod";
import { BRAND } from "@/config/brand";
import { containsXssPayload, validateEthicalRewardRule } from "@/lib/security/sanitize";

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

const STATIC_INTERNAL_PATHS = ["/", "/catalog", "/favorites", "/recent", "/account", "/ajuda"];
const CATALOG_FILTER_RE = /^\/catalog\?cat=(destaques|slots|classicos|outros)$/;
const INFO_PATH_RE = /^\/ajuda#[a-z0-9-]{1,48}$/;

/** Só caminhos internos conhecidos: nada de URL absoluta, protocolo, `//host` ou parâmetros arbitrários. */
export function isAllowedInternalHref(href: string): boolean {
  if (STATIC_INTERNAL_PATHS.includes(href)) return true;
  if ((AUTHORIZED_DEMO_ROUTES as readonly string[]).includes(href)) return true;
  return CATALOG_FILTER_RE.test(href) || INFO_PATH_RE.test(href);
}

/** Termos de incentivo financeiro/aposta proibidos em conteúdo institucional (filtro regulatório). */
const PROMOTIONAL_RE =
  /\b(b[oô]nus|bonus|dep[oó]sit\w*|saque\w*|cashback|aposte|apostar|rodadas?\s+gr[aá]tis|free\s*spins?|promo[cç][aã]o|promo\b|ganhe|pr[eê]mio\s+garantido|odds?\s+turbinad\w*|indique\s+e\s+ganhe|dinheiro\s+real|pix)\b/i;

export function promotionalViolation(text: string): string | null {
  if (PROMOTIONAL_RE.test(text)) return "PROMOTIONAL_TERM";
  const ethical = validateEthicalRewardRule(text);
  return ethical.ok ? null : "ETHICAL_GUARDRAIL";
}

/** Texto puro: sem HTML/script, sem caracteres de controle, sem termos promocionais. */
function plain(max: number, min = 1) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !/[<>]/.test(v) && !containsXssPayload(v), "HTML não é permitido; use texto puro.")
    .refine((v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v), "Caracteres de controle não são permitidos.")
    .refine((v) => promotionalViolation(v) === null, "Conteúdo promocional/financeiro é proibido no CMS institucional.");
}

const href = z.string().trim().max(120).refine(isAllowedInternalHref, "Link deve ser um caminho interno autorizado.");
const assetId = z.string().regex(/^cma_[a-f0-9]{32}$/);
/** Marca atual (config/brand.ts): nome fixo, só os arquivos oficiais e a paleta autorizada. Nada novo sem o proprietário. */
const BRAND_COLORS = Object.values(BRAND.palette) as [string, ...string[]];
const BRAND_ASSET_KEYS = Object.keys(BRAND.assets) as [keyof typeof BRAND.assets, ...(keyof typeof BRAND.assets)[]];
export const AUTHORIZED_BRAND = { tradeName: BRAND.name, assets: BRAND.assets, colors: BRAND_COLORS, assetKeys: BRAND_ASSET_KEYS };

export const PAYLOAD_SCHEMAS = {
  banner: z
    .object({
      kicker: plain(40).optional(),
      headline: plain(80),
      text: plain(200),
      alt: plain(140),
      desktopAssetId: assetId,
      mobileAssetId: assetId.optional(),
      ctaLabel: plain(32).optional(),
      ctaHref: href.optional(),
    })
    .strict()
    .refine((b) => !b.ctaLabel === !b.ctaHref, "Rótulo e link do botão devem ser informados juntos."),
  notice: z.object({ text: plain(200), tone: z.enum(["info", "warning"]), href: href.optional() }).strict(),
  info_text: z.object({ anchor: z.string().regex(/^[a-z0-9-]{1,48}$/), heading: plain(80), body: plain(2000) }).strict(),
  help_article: z.object({ anchor: z.string().regex(/^[a-z0-9-]{1,48}$/), question: plain(140), answer: plain(1500) }).strict(),
  footer: z
    .object({ text: plain(280), links: z.array(z.object({ label: plain(40), href }).strict()).max(6) })
    .strict(),
  institutional: z.object({ heading: plain(80), body: plain(1200) }).strict(),
  category: z
    .object({ key: z.enum(["destaques", "slots", "classicos", "outros"]), label: plain(40), description: plain(160) })
    .strict(),
  cover: z
    .object({
      demoRoute: z.enum(AUTHORIZED_DEMO_ROUTES),
      assetId,
      alt: plain(140),
      licenseRef: z.string().trim().regex(/^LIC-[A-Z0-9-]{4,40}$/, "Referência de licença obrigatória (LIC-...)."),
    })
    .strict(),
  brand: z
    .object({
      tradeName: z.literal(BRAND.name),
      primaryLogo: z.enum(BRAND_ASSET_KEYS),
      symbol: z.enum(BRAND_ASSET_KEYS),
      wordmark: z.enum(BRAND_ASSET_KEYS),
      favicon: z.enum(BRAND_ASSET_KEYS),
      primaryColor: z.enum(BRAND_COLORS),
      accentColor: z.enum(BRAND_COLORS),
      tagline: plain(120),
    })
    .strict(),
} satisfies Record<ContentType, z.ZodType>;

export const ScheduleSchema = z
  .object({ startAt: z.iso.datetime().nullable().optional(), endAt: z.iso.datetime().nullable().optional() })
  .strict()
  .refine((s) => !s.startAt || !s.endAt || Date.parse(s.startAt) < Date.parse(s.endAt), "Início deve ser anterior ao fim.");
export type Schedule = z.infer<typeof ScheduleSchema>;

export function parsePayload(type: ContentType, payload: unknown): Record<string, unknown> {
  return PAYLOAD_SCHEMAS[type].parse(payload) as Record<string, unknown>;
}

/** IDs de assets referenciados por um payload (para validação de existência e para o endpoint público). */
export function referencedAssetIds(payload: Record<string, unknown>): string[] {
  return ["desktopAssetId", "mobileAssetId", "assetId"]
    .map((k) => payload[k])
    .filter((v): v is string => typeof v === "string");
}

/** Diferença campo a campo entre duas versões (comparação de versões no painel). */
export function diffPayloads(a: Record<string, unknown>, b: Record<string, unknown>) {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => ({ field: k, before: a[k] ?? null, after: b[k] ?? null }));
}

/** Corpo HTTP de criação/edição de rascunho (compartilhado pelas rotas). */
export const DraftBodySchema = z
  .object({
    title: z.string().min(3).max(80),
    description: z.string().max(240).default(""),
    position: z.number().int().min(0).max(999),
    payload: z.record(z.string(), z.unknown()),
    schedule: ScheduleSchema.optional(),
    reason: z.string().min(3).max(240).optional(),
  })
  .strict();

