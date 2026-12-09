/**
 * Configuração centralizada da identidade visual e comercial do Player.
 * Identificadores técnicos internos (`CORE_ZERO`) permanecem fora da UI voltada ao usuário.
 */
export const BRAND = {
  /** Nome comercial exibido nas interfaces do jogador (centralizado para eventual renomeação). */
  name: "Esmeralda Bet",
  shortName: "Esmeralda",
  /** Identificador técnico interno (nunca exibir como marca ao usuário final). */
  internalTechnicalId: "CORE_ZERO",
  assets: {
    logoFull: "/brand/esmeralda-logo.webp",
    symbol: "/brand/esmeralda-simbolo.webp",
    wordmark: "/brand/esmeralda-wordmark.webp",
    authEmblem: "/art/auth-18c/brand/esmeralda-bet-emblem.webp",
    authLogo: "/art/auth-18c/brand/esmeralda-bet-logo.webp",
  },
  palette: {
    emerald: "#10c27a",
    deepEmerald: "#062b1c",
    obsidian: "#0b1411",
    surface: "#12211c",
    gold: "#d9b56a",
    offWhite: "#f5f7f4",
  },
  copy: {
    homeTitle: "Esmeralda Bet — Experiência Interativa",
    homeDescription:
      "Plataforma Esmeralda Bet em ambiente privado de homologação com créditos demonstrativos, catálogo de jogos e central de conta.",
    stagingBadge: "Ambiente privado de homologação · Sem dinheiro real",
    stagingShortNote: "Homologação · Créditos demonstrativos sem valor monetário real",
  },
} as const;
