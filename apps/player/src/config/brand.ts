/**
 * Configuração centralizada da identidade visual e comercial do Player.
 * Identificadores técnicos internos (`CORE_ZERO`) permanecem fora da UI voltada ao usuário.
 */
export const BRAND = {
  /** Nome comercial exibido nas interfaces do jogador (centralizado). */
  name: "NobreBet",
  shortName: "Nobre",
  displayName: "NobreBet",
  /** Identificador técnico interno (nunca exibir como marca ao usuário final). */
  internalTechnicalId: "CORE_ZERO",
  assets: {
    logoFull: "/brand/nobrebet/logo-full.webp",
    logoHorizontal: "/brand/nobrebet/logo-horizontal.webp",
    logoNav: "/brand/nobrebet/logo-nav.webp",
    symbol: "/brand/nobrebet/logo-symbol.webp",
    symbolNav: "/brand/nobrebet/symbol-nav.webp",
    wordmark: "/brand/nobrebet/logo-wordmark.webp",
    authEmblem: "/brand/nobrebet/logo-symbol.webp",
    authLogo: "/brand/nobrebet/logo-full.webp",
    favicon32: "/brand/nobrebet/favicon-32.png",
    favicon192: "/brand/nobrebet/favicon-192.png",
    favicon512: "/brand/nobrebet/favicon-512.png",
    appleTouchIcon: "/brand/nobrebet/apple-touch-icon.png",
  },
  palette: {
    background: "#121212",
    surface: "#1C1E21",
    card: "#25282C",
    border: "#34383E",
    bronzePrimary: "#B88245",
    bronzeLight: "#E4B779",
    bronzeDark: "#7A4A1E",
    metallicSilver: "#B8B8B8",
    textPrimary: "#F2EDE7",
    textSecondary: "#B8B8B8",
    lightBackground: "#F2EDE7",
    lightSurface: "#FFFFFF",
    lightBorder: "#DDD5CA",
    lightText: "#25282C",
    lightTextSecondary: "#62666B",
    lightBronze: "#8A5728",
  },
  copy: {
    homeTitle: "NobreBet — Experiência Interativa",
    homeDescription:
      "Plataforma NobreBet em ambiente privado de homologação com créditos demonstrativos, catálogo de jogos e central de conta.",
    stagingBadge: "Ambiente privado de homologação · Sem dinheiro real",
    stagingShortNote: "Homologação · Créditos demonstrativos sem valor monetário real",
  },
} as const;
