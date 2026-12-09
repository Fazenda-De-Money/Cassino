// Fixtures do Design Lab — catálogo REAL (reaproveitado de config/product-catalog) +
// dados SINTÉTICOS de conta/notificações. Nada aqui toca autenticação, ledger ou banco.
import {
  PRODUCT_CATALOG_ITEMS,
  normalizeCatalogSearch,
  type ProductCatalogItem,
} from "@/config/product-catalog";

export type LabProposal = "a" | "b" | "c";
export type LabCategory = "todos" | "destaques" | "slots" | "classicos" | "outros";
export type LabGame = ProductCatalogItem;

export const LAB_PROPOSALS: ReadonlyArray<{
  key: LabProposal;
  slug: string;
  name: string;
  summary: string;
}> = [
  {
    key: "a",
    slug: "proposta-a",
    name: "Compact Pro",
    summary: "Sidebar recolhível, prateleiras horizontais e alta densidade.",
  },
  {
    key: "b",
    slug: "proposta-b",
    name: "Editorial Premium",
    summary: "Header horizontal, banner cinematográfico e coleções editoriais.",
  },
  {
    key: "c",
    slug: "proposta-c",
    name: "Modern Dark",
    summary: "Navegação segmentada, destaque interativo e superfícies planas.",
  },
];

export const LAB_GAMES: readonly LabGame[] = PRODUCT_CATALOG_ITEMS;

export const LAB_CATEGORIES: ReadonlyArray<{ key: LabCategory; label: string; short: string }> = [
  { key: "todos", label: "Todos os jogos", short: "Todos" },
  { key: "destaques", label: "Destaques", short: "Destaques" },
  { key: "slots", label: "Slots demonstrativos", short: "Slots" },
  { key: "classicos", label: "Mesa e clássicos", short: "Clássicos" },
  { key: "outros", label: "Outros formatos", short: "Outros" },
];

export function parseLabCategory(raw: string | null | undefined): LabCategory {
  return LAB_CATEGORIES.some((c) => c.key === raw) ? (raw as LabCategory) : "todos";
}

export function filterGames(category: LabCategory, query = ""): LabGame[] {
  const q = normalizeCatalogSearch(query.trim());
  return LAB_GAMES.filter((g) => {
    if (category === "destaques" && !g.isFeatured) return false;
    if (category === "slots" && g.productCategory !== "slots") return false;
    if (category === "classicos" && g.productCategory !== "classics") return false;
    if (category === "outros" && g.productCategory !== "other") return false;
    if (!q) return true;
    return normalizeCatalogSearch(`${g.title} ${g.searchKeywords}`).includes(q);
  }).sort((a, b) =>
    category === "destaques" ? (a.featuredRank ?? 99) - (b.featuredRank ?? 99) : 0,
  );
}

export const FEATURED_GAMES = filterGames("destaques");

export function gameById(id: string): LabGame | undefined {
  return LAB_GAMES.find((g) => g.id === id);
}

/** Sessão de DEMONSTRAÇÃO — não representa autenticação real. */
export const SYNTHETIC_PROFILE = {
  displayName: "Visitante Demo",
  handle: "visitante.demo",
  email: "visitante@exemplo.test",
  memberSince: "março de 2026",
  initials: "VD",
} as const;

export interface LabNotification {
  id: string;
  title: string;
  body: string;
  when: string;
  unread: boolean;
  kind: "conta" | "catalogo" | "seguranca";
}

export const SYNTHETIC_NOTIFICATIONS: readonly LabNotification[] = [
  {
    id: "n1",
    title: "Novo título no catálogo",
    body: "Guardião Lynx foi adicionado às demonstrações.",
    when: "há 2 h",
    unread: true,
    kind: "catalogo",
  },
  {
    id: "n2",
    title: "Novo acesso detectado",
    body: "Sessão iniciada em Chrome · Linux. Não foi você? Revise suas sessões.",
    when: "ontem",
    unread: true,
    kind: "seguranca",
  },
  {
    id: "n3",
    title: "Preferências salvas",
    body: "Seus limites de uso responsável foram atualizados.",
    when: "3 dias",
    unread: false,
    kind: "conta",
  },
];

export interface AccountSection {
  key: string;
  label: string;
  description: string;
}

export const ACCOUNT_SECTIONS: readonly AccountSection[] = [
  { key: "perfil", label: "Perfil", description: "Nome de exibição e avatar." },
  { key: "dados", label: "Dados pessoais", description: "E-mail e informações de contato." },
  { key: "seguranca", label: "Segurança", description: "Senha, verificação em duas etapas e sessões." },
  { key: "preferencias", label: "Preferências", description: "Idioma, tema e movimento." },
  { key: "notificacoes", label: "Notificações", description: "Escolha o que você quer receber." },
  { key: "privacidade", label: "Privacidade", description: "Dados, consentimentos e exportação." },
  { key: "historico", label: "Histórico", description: "Demonstrações abertas recentemente." },
  { key: "uso-responsavel", label: "Uso responsável", description: "Lembretes de tempo e pausas." },
];

export const SYNTHETIC_SESSIONS = [
  { id: "s1", device: "Chrome · Linux", place: "Sessão atual", current: true },
  { id: "s2", device: "Safari · iPhone", place: "há 2 dias", current: false },
  { id: "s3", device: "Firefox · Windows", place: "há 9 dias", current: false },
] as const;

export const SUPPORT_TOPICS = [
  { q: "O que é o ambiente de homologação?", a: "É uma versão privada da Esmeralda Bet para avaliação. Os créditos são demonstrativos (FCRED) e não há dinheiro real, depósitos ou saques." },
  { q: "Como favoritar um jogo?", a: "Toque no coração da capa. Seus favoritos ficam salvos neste navegador e aparecem em Favoritos." },
  { q: "Como ativo a verificação em duas etapas?", a: "Em Minha conta › Segurança, escolha Ativar verificação e siga as instruções do aplicativo autenticador." },
  { q: "Como defino um lembrete de pausa?", a: "Em Minha conta › Uso responsável, escolha o intervalo do lembrete. Ele aparece mesmo durante uma demonstração." },
] as const;
