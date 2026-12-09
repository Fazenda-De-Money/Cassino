export type CmsPreviewModuleId =
  | "banners"
  | "notices"
  | "covers"
  | "categories"
  | "brand_palette"
  | "ordering"
  | "schedule"
  | "preview";

export interface CmsPreviewModuleItem {
  readonly id: CmsPreviewModuleId;
  readonly label: string;
  readonly surface: string;
  readonly workflowStage: "rascunho" | "revisao";
  readonly headline: string;
  readonly body: string;
  readonly primaryTag: string;
  readonly accentHex: string;
  readonly scheduleWindow: string;
  readonly sortOrder: number;
}

export const INITIAL_CMS_PREVIEW_MODULES: readonly CmsPreviewModuleItem[] = [
  {
    id: "banners",
    label: "Banners Institucionais",
    surface: "Player · /",
    workflowStage: "revisao",
    headline: "Experiência Esmeralda Bet em Homologação",
    body: "Demonstrações visuais e interativas com créditos FCRED sem movimentação financeira real.",
    primaryTag: "FCRED · Demonstrativo",
    accentHex: "#10c27a",
    scheduleWindow: "Contínuo (staging privado)",
    sortOrder: 1,
  },
  {
    id: "notices",
    label: "Textos e Avisos",
    surface: "Player · /account/support",
    workflowStage: "revisao",
    headline: "Transparência de Ambiente",
    body: "Créditos FCRED não possuem valor monetário e não habilitam depósitos ou saques reais.",
    primaryTag: "Aviso obrigatório",
    accentHex: "#d9b56a",
    scheduleWindow: "Sempre visível",
    sortOrder: 2,
  },
  {
    id: "covers",
    label: "Capas do Catálogo",
    surface: "Player · /catalog",
    workflowStage: "revisao",
    headline: "Grade Padronizada 4:5 (WebP)",
    body: "Capas locais de Touro Obsidiana, Tigre Imperial, Lebre de Jade, Guardião Lynx e Aviador Esmeralda.",
    primaryTag: "Asset local licenciado",
    accentHex: "#10c27a",
    scheduleWindow: "Sempre visível",
    sortOrder: 3,
  },
  {
    id: "categories",
    label: "Categorias",
    surface: "Player · /catalog",
    workflowStage: "revisao",
    headline: "Destaques · Slots · Clássicos · Outros",
    body: "Agrupamento canônico alinhado às rotas ?cat=destaques, slots, classicos e outros.",
    primaryTag: "Taxonomia canônica",
    accentHex: "#0ea86a",
    scheduleWindow: "Sempre visível",
    sortOrder: 4,
  },
  {
    id: "brand_palette",
    label: "Identidade Visual e Paleta",
    surface: "Player & Backoffice",
    workflowStage: "revisao",
    headline: "Obsidiana + Esmeralda + Ouro Suave",
    body: "Logo oficial Esmeralda Bet WebP com tokens #0B1411, #10C27A e #D9B56A.",
    primaryTag: "Brand locked",
    accentHex: "#10c27a",
    scheduleWindow: "Permamente",
    sortOrder: 5,
  },
  {
    id: "ordering",
    label: "Ordenação de Vitrine",
    surface: "Player · / e /catalog",
    workflowStage: "rascunho",
    headline: "Ordem Prioritária de Demonstração",
    body: "1. Touro Obsidiana · 2. Tigre Imperial · 3. Aviador Esmeralda · 4. Lebre de Jade · 5. Guardião Lynx.",
    primaryTag: "Preview sem gravação",
    accentHex: "#d9b56a",
    scheduleWindow: "Rascunho local",
    sortOrder: 6,
  },
  {
    id: "schedule",
    label: "Agendamento Editorial",
    surface: "Backoffice · /backoffice/content",
    workflowStage: "rascunho",
    headline: "Janela de Homologação Privada",
    body: "Agendamento simulado localmente para revisão visual; publicação remota bloqueada nesta fase.",
    primaryTag: "REMOTE_PUBLICATION = FALSE",
    accentHex: "#b8c9c0",
    scheduleWindow: "2026-12-09 00:00 — 2026-12-31 23:59 UTC",
    sortOrder: 7,
  },
  {
    id: "preview",
    label: "Pré-visualização Antes de Publicar",
    surface: "Backoffice · Simulação CMS",
    workflowStage: "revisao",
    headline: "Prévia Segura Somente Navegador",
    body: "Permite validar contraste, título e enquadramento localmente sem alterar o servidor.",
    primaryTag: "PREVIEW_LOCAL_FIXTURE",
    accentHex: "#10c27a",
    scheduleWindow: "Instantâneo no cliente",
    sortOrder: 8,
  },
];
