import "server-only";
import { z } from "zod";
import { EMPTY_CMS, type PlayerCmsContent } from "@/lib/cms/types";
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

const assetUrl = (id: string, w: number) => `/api/cms/asset/${id}?w=${w}`;

export function mapSnapshot(raw: unknown): PlayerCmsContent {
  const snap = Snapshot.parse(raw);
  const widths = (id: string) => (snap.assets[id] ?? []).map((v) => v.width);
  const out: PlayerCmsContent = { ...EMPTY_CMS, source: "cms", banners: [], notices: [], help: [], info: [], institutional: [] };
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
