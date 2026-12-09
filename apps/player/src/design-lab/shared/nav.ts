import {
  CircleHelp,
  Clock,
  Dices,
  Gamepad2,
  Heart,
  House,
  Layers,
  LayoutGrid,
  Settings,
  Shapes,
  User,
  type LucideIcon,
} from "lucide-react";

export interface LabNavItem {
  id: string;
  label: string;
  /** caminho relativo à base da proposta ("" = início) */
  path: string;
  icon: LucideIcon;
}

export const NAV_EXPLORE: readonly LabNavItem[] = [
  { id: "inicio", label: "Início", path: "", icon: House },
  { id: "catalogo", label: "Catálogo", path: "catalogo", icon: LayoutGrid },
  { id: "favoritos", label: "Favoritos", path: "favoritos", icon: Heart },
  { id: "recentes", label: "Recentes", path: "recentes", icon: Clock },
];

export const NAV_CATEGORIES: readonly LabNavItem[] = [
  { id: "slots", label: "Slots", path: "catalogo?cat=slots", icon: Layers },
  { id: "classicos", label: "Mesa e clássicos", path: "catalogo?cat=classicos", icon: Dices },
  { id: "outros", label: "Outros formatos", path: "catalogo?cat=outros", icon: Shapes },
  // rota absoluta: o lobby PG Soft só existe no Player oficial
  { id: "pgsoft", label: "PG Soft", path: "/jogos/pg", icon: Gamepad2 },
];

export const NAV_ACCOUNT: readonly LabNavItem[] = [
  { id: "conta", label: "Minha conta", path: "conta", icon: User },
  { id: "configuracoes", label: "Configurações", path: "conta?secao=preferencias", icon: Settings },
  { id: "suporte", label: "Suporte", path: "suporte", icon: CircleHelp },
];

export const CATEGORY_ICON = Gamepad2;

/**
 * Rotas oficiais do Player para cada tela do design canônico (base "" = Player em produção).
 * No laboratório (base "/design-lab/proposta-x") os caminhos continuam relativos à proposta.
 */
const CANONICAL_ROUTES: Record<string, string> = {
  "": "/",
  catalogo: "/catalog",
  favoritos: "/favorites",
  recentes: "/recent",
  conta: "/account",
  notificacoes: "/account/notifications",
  suporte: "/account/support",
  acesso: "/login",
};
const CANONICAL_ACCOUNT: Record<string, string> = {
  perfil: "/account/profile",
  seguranca: "/account/security",
  preferencias: "/account/preferences",
  privacidade: "/account/privacy",
  "uso-responsavel": "/account/responsible-use",
  historico: "/account/history",
};

export function href(base: string, path: string) {
  if (path.startsWith("/")) return path;
  if (base) return path ? `${base}/${path}` : base;
  const [p, qs] = path.split("?");
  if (p === "conta" && qs?.startsWith("secao=")) return CANONICAL_ACCOUNT[qs.slice(6)] ?? "/account";
  if (p === "acesso") return qs === "etapa=cadastro" ? "/register" : "/login";
  const target = CANONICAL_ROUTES[p] ?? "/";
  return qs ? `${target}?${qs}` : target;
}

/** Tela canônica (chave do laboratório) a partir da rota oficial do Player. */
export function screenFromPath(pathname: string): string {
  if (pathname.startsWith("/account")) return "conta";
  const hit = Object.entries(CANONICAL_ROUTES).find(([, route]) => route === pathname);
  return hit ? hit[0] : pathname.replace(/^\//, "");
}

/** Item ativo: compara só o primeiro segmento da tela (categorias usam ?cat). */
export function isActive(item: LabNavItem, screen: string, cat: string | null) {
  const [p, qs] = item.path.split("?");
  if (qs) return screen === p && qs === `cat=${cat}`;
  if (p === "catalogo") return screen === "catalogo" && !cat;
  if (p.startsWith("conta")) return screen === "conta";
  return screen === p;
}
