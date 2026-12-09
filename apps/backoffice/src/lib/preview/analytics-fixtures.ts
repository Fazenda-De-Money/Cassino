export type AnalyticsPeriodKey = "today" | "7d" | "30d" | "custom";

export interface TopRouteAggregate {
  readonly route: string;
  readonly label: string;
  readonly views: number;
}

export interface TopDemoAggregate {
  readonly slug: string;
  readonly title: string;
  readonly sessions: number;
}

export interface SyntheticAnalyticsPeriodSnapshot {
  readonly key: AnalyticsPeriodKey;
  readonly label: string;
  readonly registeredUsers: number;
  readonly activeSessions: number;
  readonly aggregateVisits: number;
  readonly serviceAvailabilityPct: string;
  readonly authFailures: number;
  readonly appErrors: number;
  readonly securityIncidents: number;
  readonly p95LatencyMs: number;
  readonly topPages: readonly TopRouteAggregate[];
  readonly topDemos: readonly TopDemoAggregate[];
}

export const SYNTHETIC_ANALYTICS_SNAPSHOTS: Record<AnalyticsPeriodKey, SyntheticAnalyticsPeriodSnapshot> = {
  today: {
    key: "today",
    label: "Hoje (dados sintéticos)",
    registeredUsers: 18,
    activeSessions: 7,
    aggregateVisits: 142,
    serviceAvailabilityPct: "99.4%",
    authFailures: 3,
    appErrors: 1,
    securityIncidents: 0,
    p95LatencyMs: 84,
    topPages: [
      { route: "/", label: "Lobby Player", views: 54 },
      { route: "/catalog", label: "Catálogo Oficial", views: 39 },
      { route: "/account", label: "Minha Conta", views: 24 },
      { route: "/wallet", label: "Carteira FCRED", views: 15 },
    ],
    topDemos: [
      { slug: "touro-obsidiana", title: "Touro Obsidiana", sessions: 28 },
      { slug: "tigre-imperial", title: "Tigre Imperial", sessions: 22 },
      { slug: "aviador-esmeralda", title: "Aviador Esmeralda", sessions: 19 },
      { slug: "lebre-de-jade", title: "Lebre de Jade", sessions: 14 },
    ],
  },
  "7d": {
    key: "7d",
    label: "Últimos 7 dias (dados sintéticos)",
    registeredUsers: 42,
    activeSessions: 14,
    aggregateVisits: 968,
    serviceAvailabilityPct: "99.6%",
    authFailures: 11,
    appErrors: 4,
    securityIncidents: 0,
    p95LatencyMs: 91,
    topPages: [
      { route: "/", label: "Lobby Player", views: 340 },
      { route: "/catalog", label: "Catálogo Oficial", views: 265 },
      { route: "/favorites", label: "Favoritos", views: 121 },
      { route: "/account/security", label: "Segurança da Conta", views: 88 },
    ],
    topDemos: [
      { slug: "touro-obsidiana", title: "Touro Obsidiana", sessions: 185 },
      { slug: "tigre-imperial", title: "Tigre Imperial", sessions: 151 },
      { slug: "lebre-de-jade", title: "Lebre de Jade", sessions: 112 },
      { slug: "guardiao-lynx", title: "Guardião Lynx", sessions: 94 },
    ],
  },
  "30d": {
    key: "30d",
    label: "Últimos 30 dias (dados sintéticos)",
    registeredUsers: 96,
    activeSessions: 21,
    aggregateVisits: 3820,
    serviceAvailabilityPct: "99.7%",
    authFailures: 29,
    appErrors: 12,
    securityIncidents: 1,
    p95LatencyMs: 96,
    topPages: [
      { route: "/", label: "Lobby Player", views: 1410 },
      { route: "/catalog", label: "Catálogo Oficial", views: 1090 },
      { route: "/account", label: "Minha Conta", views: 540 },
      { route: "/wallet/deposit", label: "Depósito FCRED (Demo)", views: 290 },
    ],
    topDemos: [
      { slug: "touro-obsidiana", title: "Touro Obsidiana", sessions: 690 },
      { slug: "tigre-imperial", title: "Tigre Imperial", sessions: 615 },
      { slug: "aviador-esmeralda", title: "Aviador Esmeralda", sessions: 492 },
      { slug: "coinflip", title: "Cara ou Coroa", sessions: 380 },
    ],
  },
  custom: {
    key: "custom",
    label: "Intervalo personalizado (dados sintéticos)",
    registeredUsers: 58,
    activeSessions: 12,
    aggregateVisits: 1490,
    serviceAvailabilityPct: "99.5%",
    authFailures: 14,
    appErrors: 5,
    securityIncidents: 0,
    p95LatencyMs: 89,
    topPages: [
      { route: "/", label: "Lobby Player", views: 512 },
      { route: "/catalog", label: "Catálogo Oficial", views: 410 },
      { route: "/recent", label: "Recentes", views: 215 },
      { route: "/account/preferences", label: "Preferências", views: 148 },
    ],
    topDemos: [
      { slug: "touro-obsidiana", title: "Touro Obsidiana", sessions: 274 },
      { slug: "lebre-de-jade", title: "Lebre de Jade", sessions: 219 },
      { slug: "tigre-imperial", title: "Tigre Imperial", sessions: 198 },
      { slug: "dice", title: "Dado D6", sessions: 140 },
    ],
  },
};
