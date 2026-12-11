import "server-only";
import { z } from "zod";
import { BRAND } from "@/config/brand";
import { EMPTY_CMS, type CmsCategoryKey, type PlayerCmsContent } from "@/lib/cms/types";
import { getPlayerServerConfig } from "@/lib/server/config";

export const CMS_CACHE_TAG = "cms-published";
const TIMEOUT_MS = 400;

/** Defesa em profundidade: o Player revalida o que o CMS mandou (texto sem marcação, links internos, IDs de imagem). */
const text = (max: number) => z.string().max(max).refine((v) => !/[<>]/.test(v));
const internalHref = z.string().max(120).regex(/^\/(?!\/)[a-z0-9/_?=#&-]*$/i);
const assetId = z.string().regex(/^cma_[a-f0-9]{32}$/);

const Item = z.object({ id: z.string().max(64), type: z.string(), version: z.number(), position: z.number(), payload: z.record(z.string(), z.unknown()) });
const Snapshot = z.object({ contractVersion: z.literal(1), items: z.array(Item).max(200), assets: z.record(z.string(), z.array(z.object({ width: z.number(), height: z.number() }))) });

const Banner = z.object({ kicker: text(40).optional(), headline: text(80), text: text(200), alt: text(140), desktopAssetId: assetId, mobileAssetId: assetId.optional(), ctaLabel: text(32).optional(), ctaHref: internalHref.optional() });
const Notice = z.object({ text: text(200), tone: z.enum(["info", "warning"]), href: internalHref.optional() });
const Article = z.object({ anchor: z.string().regex(/^[a-z0-9-]{1,48}$/), question: text(140).optional(), answer: text(1500).optional(), heading: text(80).optional(), body: text(2000).optional() });
const Footer = z.object({ text: text(280), links: z.array(z.object({ label: text(40), href: internalHref })).max(6) });
const Institutional = z.object({ heading: text(80), body: text(1200) });
const PROMOTIONAL_RE =
  /\b(b[oô]nus|bonus|dep[oó]sit\w*|saque\w*|cashback|aposte|apostar|rodadas?\s+gr[aá]tis|free\s*spins?|promo[cç][aã]o|promo\b|ganhe|pr[eê]mio\s+garantido|odds?\s+turbinad\w*|indique\s+e\s+ganhe|dinheiro\s+real|pix)\b/i;
const cleanText = (max: number) => text(max).refine((v) => !PROMOTIONAL_RE.test(v));
const AUTHORIZED_DEMO_ROUTES = new Set<string>([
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
]);
const BRAND_ASSET_KEYS = Object.keys(BRAND.assets) as [keyof typeof BRAND.assets, ...(keyof typeof BRAND.assets)[]];
const BRAND_COLORS = [...new Set(Object.values(BRAND.palette))] as [string, ...string[]];
const Category = z.object({ key: z.enum(["destaques", "slots", "classicos", "outros"]), label: cleanText(40), description: cleanText(160) });
const Cover = z.object({
  demoRoute: z.string().refine((v) => AUTHORIZED_DEMO_ROUTES.has(v)),
  assetId,
  alt: cleanText(140),
  licenseRef: z.string().trim().regex(/^LIC-[A-Z0-9-]{4,40}$/),
});
const BrandItem = z.object({
  tradeName: z.literal(BRAND.name),
  primaryLogo: z.enum(BRAND_ASSET_KEYS),
  symbol: z.enum(BRAND_ASSET_KEYS),
  wordmark: z.enum(BRAND_ASSET_KEYS),
  favicon: z.enum(BRAND_ASSET_KEYS),
  primaryColor: z.enum(BRAND_COLORS),
  accentColor: z.enum(BRAND_COLORS),
  tagline: cleanText(120),
});

const assetUrl = (id: string, w: number) => `/api/cms/asset/${id}?w=${w}`;

export function mapSnapshot(raw: unknown): PlayerCmsContent {
  const snap = Snapshot.parse(raw);
  const widths = (id: string) => (snap.assets[id] ?? []).map((v) => v.width);
  const out: PlayerCmsContent = {
    ...EMPTY_CMS,
    source: "cms",
    banners: [],
    notices: [],
    help: [],
    info: [],
    institutional: [],
    categories: {},
    covers: {},
    brand: null,
  };
  for (const item of snap.items) {
    if (item.type === "banner") {
      const b = Banner.safeParse(item.payload);
      if (!b.success || !widths(b.data.desktopAssetId).includes(1280)) continue;
      const mobile = b.data.mobileAssetId ? widths(b.data.mobileAssetId).filter((w) => w === 390 || w === 768) : [];
      out.banners.push({
        id: item.id,
        kicker: b.data.kicker ?? "",
        headline: b.data.headline,
        text: b.data.text,
        alt: b.data.alt,
        desktop: assetUrl(b.data.desktopAssetId, 1280),
        mobileSrcSet: mobile.length ? mobile.map((w) => `${assetUrl(b.data.mobileAssetId!, w)} ${w}w`).join(", ") : null,
        cta: b.data.ctaLabel && b.data.ctaHref ? { label: b.data.ctaLabel, href: b.data.ctaHref } : null,
      });
    } else if (item.type === "notice") {
      const n = Notice.safeParse(item.payload);
      if (n.success) out.notices.push({ id: item.id, text: n.data.text, tone: n.data.tone, href: n.data.href ?? null });
    } else if (item.type === "help_article" || item.type === "info_text") {
      const a = Article.safeParse(item.payload);
      if (!a.success) continue;
      const title = a.data.question ?? a.data.heading ?? "";
      const body = a.data.answer ?? a.data.body ?? "";
      if (title && body) (item.type === "help_article" ? out.help : out.info).push({ id: item.id, anchor: a.data.anchor, title, body });
    } else if (item.type === "institutional") {
      const i = Institutional.safeParse(item.payload);
      if (i.success) out.institutional.push({ id: item.id, ...i.data });
    } else if (item.type === "footer" && !out.footer) {
      const f = Footer.safeParse(item.payload);
      if (f.success) out.footer = f.data;
    } else if (item.type === "category") {
      const c = Category.safeParse(item.payload);
      if (c.success) out.categories[c.data.key as CmsCategoryKey] = { label: c.data.label, description: c.data.description };
    } else if (item.type === "cover") {
      const cv = Cover.safeParse(item.payload);
      const ws = cv.success ? widths(cv.data.assetId).filter((w) => w > 0).sort((a, b) => a - b) : [];
      if (cv.success && ws.length > 0) {
        out.covers[cv.data.demoRoute] = {
          src: assetUrl(cv.data.assetId, ws.includes(480) ? 480 : ws[0]),
          srcSet: ws.length > 1 ? ws.map((w) => `${assetUrl(cv.data.assetId, w)} ${w}w`).join(", ") : null,
          alt: cv.data.alt,
          licenseRef: cv.data.licenseRef,
        };
      }
    } else if (item.type === "brand" && !out.brand) {
      const br = BrandItem.safeParse(item.payload);
      if (br.success) {
        out.brand = {
          tradeName: br.data.tradeName,
          tagline: br.data.tagline,
          primaryLogo: BRAND.assets[br.data.primaryLogo],
          symbol: BRAND.assets[br.data.symbol],
          wordmark: BRAND.assets[br.data.wordmark],
          favicon: BRAND.assets[br.data.favicon],
          primaryColor: br.data.primaryColor,
          accentColor: br.data.accentColor,
        };
      }
    }
  }
  out.banners = out.banners.slice(0, 3);
  out.notices = out.notices.slice(0, 2);
  return out;
}

/**
 * Conteúdo publicado com cache de dados do Next (60 s + tag invalidada na publicação) e timeout curto.
 * Qualquer falha (CMS fora, contrato inválido, sem segredo) cai no fallback: a página usa o conteúdo estático atual.
 */
export async function getPublishedContent(): Promise<PlayerCmsContent> {
  const cfg = getPlayerServerConfig();
  if (!cfg.pamInternalBffSecret) return EMPTY_CMS;
  try {
    const res = await fetch(`${cfg.pamBaseUrl}/api/v1/internal/content/published`, {
      headers: { "x-corezero-internal-client": "player-bff", "x-corezero-internal-auth": cfg.pamInternalBffSecret },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 60, tags: [CMS_CACHE_TAG] },
    });
    if (!res.ok) {
      await res.body?.cancel();
      return EMPTY_CMS;
    }
    return mapSnapshot(await res.json());
  } catch {
    return EMPTY_CMS;
  }
}
