/** Conteúdo publicado já filtrado e revalidado no servidor do Player (texto puro + caminhos internos). */
export interface CmsBanner {
  id: string;
  kicker: string;
  headline: string;
  text: string;
  alt: string;
  desktop: string;
  mobileSrcSet: string | null;
  cta: { label: string; href: string } | null;
}

export interface CmsNotice {
  id: string;
  text: string;
  tone: "info" | "warning";
  href: string | null;
}

export interface CmsArticle {
  id: string;
  anchor: string;
  title: string;
  body: string;
}

export interface CmsFooter {
  text: string;
  links: { label: string; href: string }[];
}

export interface PlayerCmsContent {
  source: "cms" | "fallback";
  banners: CmsBanner[];
  notices: CmsNotice[];
  help: CmsArticle[];
  info: CmsArticle[];
  institutional: { id: string; heading: string; body: string }[];
  footer: CmsFooter | null;
}

export const EMPTY_CMS: PlayerCmsContent = { source: "fallback", banners: [], notices: [], help: [], info: [], institutional: [], footer: null };
