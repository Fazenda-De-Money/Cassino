import { AUTHORIZED_BRAND, AUTHORIZED_DEMO_ROUTES, type ContentStatus, type ContentType } from "@/lib/cms/constants";

export type FieldDef =
  | { key: string; label: string; kind: "text" | "textarea"; max: number; optional?: boolean; hint?: string }
  | { key: string; label: string; kind: "select"; options: readonly string[]; optional?: boolean }
  | { key: string; label: string; kind: "asset"; role: "banner_desktop" | "banner_mobile" | "cover"; optional?: boolean }
  | { key: string; label: string; kind: "links" };

const HREF_HINT = "Caminho interno: /, /catalog, /catalog?cat=slots, /ajuda, /ajuda#ancora ou rota de demo autorizada.";

export const TYPE_LABELS: Record<ContentType, string> = {
  banner: "Banner institucional",
  notice: "Aviso",
  info_text: "Texto informativo",
  help_article: "Página de ajuda",
  footer: "Rodapé",
  institutional: "Informação institucional",
  category: "Categoria",
  cover: "Capa autorizada",
  brand: "Identidade visual",
};

export const STATUS_LABELS: Record<ContentStatus, { label: string; tone: "neutral" | "warning" | "info" | "success" | "danger" }> = {
  DRAFT: { label: "Rascunho", tone: "neutral" },
  PENDING_REVIEW: { label: "Em revisão", tone: "warning" },
  APPROVED: { label: "Aprovado", tone: "info" },
  PUBLISHED: { label: "Publicado", tone: "success" },
  ARCHIVED: { label: "Arquivado", tone: "danger" },
};

export const FIELDS: Record<ContentType, FieldDef[]> = {
  banner: [
    { key: "kicker", label: "Chamada curta", kind: "text", max: 40, optional: true },
    { key: "headline", label: "Título do banner", kind: "text", max: 80 },
    { key: "text", label: "Texto", kind: "textarea", max: 200 },
    { key: "alt", label: "Texto alternativo da imagem", kind: "text", max: 140, hint: "Descreva a imagem para leitores de tela." },
    { key: "desktopAssetId", label: "Imagem desktop (mín. 1280×320, proporção 2,8–4:1)", kind: "asset", role: "banner_desktop" },
    { key: "mobileAssetId", label: "Imagem mobile (mín. 390×220, proporção 1–1,8:1)", kind: "asset", role: "banner_mobile", optional: true },
    { key: "ctaLabel", label: "Rótulo do botão", kind: "text", max: 32, optional: true },
    { key: "ctaHref", label: "Link do botão", kind: "text", max: 120, optional: true, hint: HREF_HINT },
  ],
  notice: [
    { key: "text", label: "Texto do aviso", kind: "textarea", max: 200 },
    { key: "tone", label: "Tom", kind: "select", options: ["info", "warning"] },
    { key: "href", label: "Link (opcional)", kind: "text", max: 120, optional: true, hint: HREF_HINT },
  ],
  info_text: [
    { key: "anchor", label: "Âncora (a-z, 0-9, -)", kind: "text", max: 48 },
    { key: "heading", label: "Título", kind: "text", max: 80 },
    { key: "body", label: "Texto", kind: "textarea", max: 2000 },
  ],
  help_article: [
    { key: "anchor", label: "Âncora (a-z, 0-9, -)", kind: "text", max: 48 },
    { key: "question", label: "Pergunta", kind: "text", max: 140 },
    { key: "answer", label: "Resposta", kind: "textarea", max: 1500 },
  ],
  footer: [
    { key: "text", label: "Texto do rodapé", kind: "textarea", max: 280 },
    { key: "links", label: "Links (até 6)", kind: "links" },
  ],
  institutional: [
    { key: "heading", label: "Título", kind: "text", max: 80 },
    { key: "body", label: "Texto", kind: "textarea", max: 1200 },
  ],
  category: [
    { key: "key", label: "Categoria do catálogo", kind: "select", options: ["destaques", "slots", "classicos", "outros"] },
    { key: "label", label: "Rótulo", kind: "text", max: 40 },
    { key: "description", label: "Descrição", kind: "text", max: 160 },
  ],
  cover: [
    { key: "demoRoute", label: "Demo autorizada", kind: "select", options: AUTHORIZED_DEMO_ROUTES },
    { key: "assetId", label: "Imagem da capa (licenciada)", kind: "asset", role: "cover" },
    { key: "alt", label: "Texto alternativo", kind: "text", max: 140 },
    { key: "licenseRef", label: "Referência de licença (LIC-...)", kind: "text", max: 44 },
  ],
  brand: [
    { key: "tradeName", label: "Nome comercial (bloqueado)", kind: "select", options: [AUTHORIZED_BRAND.tradeName] },
    { key: "primaryLogo", label: "Logo principal", kind: "select", options: AUTHORIZED_BRAND.assetKeys },
    { key: "symbol", label: "Símbolo", kind: "select", options: AUTHORIZED_BRAND.assetKeys },
    { key: "wordmark", label: "Logo tipográfica", kind: "select", options: AUTHORIZED_BRAND.assetKeys },
    { key: "favicon", label: "Favicon", kind: "select", options: AUTHORIZED_BRAND.assetKeys },
    { key: "primaryColor", label: "Cor primária (paleta autorizada)", kind: "select", options: AUTHORIZED_BRAND.colors },
    { key: "accentColor", label: "Cor de destaque (paleta autorizada)", kind: "select", options: AUTHORIZED_BRAND.colors },
    { key: "tagline", label: "Texto institucional curto", kind: "text", max: 120 },
  ],
};

/** Remove campos opcionais vazios antes de enviar (o servidor recusa propriedades vazias em campos estritos). */
export function cleanPayload(type: ContentType, payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS[type]) {
    const v = payload[f.key];
    if (f.kind === "links") out[f.key] = Array.isArray(v) ? v.filter((l: { label?: string; href?: string }) => l.label || l.href) : [];
    else if (v !== undefined && v !== "") out[f.key] = v;
  }
  return out;
}

export function defaultPayload(type: ContentType): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS[type]) if (f.kind === "select" && !f.optional) out[f.key] = f.options[0];
  if (type === "footer") out.links = [];
  return out;
}
