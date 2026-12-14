/**
 * NobreBet — Nobre Floating Dock V1 · Motion & Route Configuration
 * Inspirado conceitualmente nos padrões de magnificação da Magic UI (MIT)
 * e apresentação flutuante expansível da Aceternity UI (MIT), com implementação
 * original dedicada à identidade Grafite & Bronze da NobreBet.
 */

export const DOCK_MOTION = {
  durationMs: {
    fast: 100,
    normal: 180,
    medium: 240,
    slow: 320,
    maxHabitual: 400,
  },
  magnification: {
    baseIconPx: 24,
    maxIconPx: 36,
    distancePx: 100,
    spring: {
      mass: 0.1,
      stiffness: 150,
      damping: 12,
    },
  },
  touch: {
    pressScale: 0.94,
    activeScale: 1.12,
    temporaryMagnification: 1.2,
  },
  indicatorSpring: {
    type: "spring" as const,
    stiffness: 380,
    damping: 30,
    mass: 0.75,
  },
  panelSpring: {
    type: "spring" as const,
    stiffness: 340,
    damping: 32,
    mass: 0.85,
  },
  reducedTransition: {
    duration: 0.01,
  },
} as const;

export type DockVariant = "magic-bronze" | "floating-glass" | "nobre-hybrid";
export type DockTheme = "dark" | "light";

export interface DockNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly iconName: "home" | "catalog" | "search" | "support" | "account" | "more";
}

export const NOBRE_DOCK_PRIMARY_ITEMS: readonly DockNavItem[] = [
  { id: "home", label: "Início", href: "/", iconName: "home" },
  { id: "catalog", label: "Catálogo", href: "/catalog", iconName: "catalog" },
  { id: "search", label: "Buscar", href: "/catalog?focus=search", iconName: "search" },
  { id: "support", label: "Suporte", href: "/account/support", iconName: "support" },
  { id: "account", label: "Conta", href: "/account", iconName: "account" },
] as const;

export interface DockSecondaryItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly category: "navegacao" | "conta";
  readonly danger?: boolean;
}

export const NOBRE_DOCK_SECONDARY_ITEMS: readonly DockSecondaryItem[] = [
  { id: "favorites", label: "Favoritos", href: "/favorites", category: "navegacao" },
  { id: "recent", label: "Recentes", href: "/recent", category: "navegacao" },
  { id: "notifications", label: "Notificações", href: "/account/notifications", category: "conta" },
  { id: "preferences", label: "Preferências", href: "/account/preferences", category: "conta" },
  { id: "security", label: "Segurança", href: "/account/security", category: "conta" },
  { id: "privacy", label: "Privacidade", href: "/account/privacy", category: "conta" },
  { id: "support-center", label: "Central de Suporte", href: "/account/support", category: "conta" },
  { id: "logout", label: "Sair da conta", href: "/api/auth/logout", category: "conta", danger: true },
] as const;
