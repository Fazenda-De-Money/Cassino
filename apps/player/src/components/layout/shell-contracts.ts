import type { ReactNode, RefObject } from "react";
import type { PlayerTheme } from "@/lib/theme";

export type ViewportTier = "mobile" | "tablet" | "desktop-compact" | "desktop-full";

export const SHELL_BREAKPOINTS_PX = {
  mobileMax: 767,
  tabletMin: 768,
  tabletMax: 1023,
  desktopCompactMin: 1024,
  desktopCompactMax: 1179,
  desktopFullMin: 1180,
} as const;

export type ShellNavIconId =
  | "compass"
  | "book-open"
  | "flask"
  | "user-check"
  | "wallet"
  | "history"
  | "user-circle"
  | "sliders"
  | "shield"
  | "help-circle";

export type ShellNavHref =
  | "/"
  | "/catalog"
  | "/catalog?category=slots"
  | "/catalog?category=classics"
  | "/catalog?filter=favorites"
  | "/catalog?filter=recent"
  | "/account"
  | "/account/profile"
  | "/account/security"
  | "/account/history"
  | "/account/preferences"
  | "/account/privacy"
  | "/account/responsible-use"
  | "/account/notifications"
  | "/account/support"
  | "/wallet"
  | "/profile"
  | "/history"
  | "/settings"
  | "/security"
  | "/help"
  | "/simulation"
  | "/simulation/roulette_eu"
  | "/simulation/slots_3x1"
  | "/simulation/dice"
  | "/simulation/coinflip"
  | "/simulation/plinko"
  | "/simulation/limbo"
  | "/jogos/pg"
  | "/verification";

export interface ShellNavItem {
  id: string;
  href: ShellNavHref;
  label: string;
  desktopLabel: string;
  shortLabel: string;
  icon: ShellNavIconId;
  group: "explore" | "account";
  primaryDesktop: boolean;
}

export interface ShellNavGroup {
  id: "explore" | "account";
  heading: string;
  items: readonly ShellNavItem[];
}

export interface ShellSessionActor {
  id: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
  requiresBirthYear?: boolean;
}

export interface ShellServicesSummary {
  onlineCount: number;
  total: number;
}

export interface CatalogFilterState {
  q: string;
  family: string | "ALL";
  renderer: "ALL" | "svg" | "pixi-v8";
  featuredOnly: boolean;
}

export interface ResponsiveContainerProps {
  as?: "div" | "main" | "section";
  id?: string;
  tabIndex?: number;
  className?: string;
  children: ReactNode;
}

export interface DesktopHeaderProps {
  actor: ShellSessionActor | null;
  servicesSummary: ShellServicesSummary | null;
  theme: PlayerTheme;
  pathname?: string;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
}

export interface DesktopNavigationProps {
  items: readonly ShellNavItem[];
  pathname: string;
  ariaLabel?: string;
}

export interface InformativeBannerProps {
  heading?: string;
  description?: string;
  badgeText?: string;
  className?: string;
}

/** Contrato congelado para implementação futura pelo Terminal 4 (< 1024 px). */
export interface MobileHeaderProps {
  actor: ShellSessionActor | null;
  servicesSummary: ShellServicesSummary | null;
  theme: PlayerTheme;
  mobileNavOpen: boolean;
  drawerId: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  compactBrandBelowPx?: number;
  onOpenDrawer: () => void;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
}

/** Contrato congelado para implementação futura pelo Terminal 4 (< 1024 px). */
export interface MobileDrawerProps {
  id: string;
  open: boolean;
  groups: readonly ShellNavGroup[];
  pathname: string;
  servicesSummary: ShellServicesSummary | null;
  appShellElementId: string;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

/** Contrato congelado para implementação futura de filtros responsivos pelo Terminal 4. */
export interface FilterSheetProps {
  open: boolean;
  state: CatalogFilterState;
  activeCount: number;
  options: {
    families: readonly string[];
    renderers: readonly ("svg" | "pixi-v8")[];
    volatilities?: readonly string[];
  };
  onChange: (next: Partial<CatalogFilterState>) => void;
  onClear: () => void;
  onClose: () => void;
  onApply: () => void;
}

/** Contrato congelado para utilitários de área segura e 100dvh pelo Terminal 4. */
export interface MobileSafeAreaProps {
  edges?: readonly ("top" | "right" | "bottom" | "left")[];
  minFullDynamicViewport?: boolean;
  className?: string;
  children: ReactNode;
}

export interface AppShellProps {
  title: string;
  subtitle?: string;
  showInformativeBanner?: boolean;
  hidePageHeader?: boolean;
  compactMainPadding?: boolean;
  heroSlot?: ReactNode;
  showFooter?: boolean;
  pathname: string;
  actor: ShellSessionActor | null;
  servicesSummary: ShellServicesSummary | null;
  theme: PlayerTheme;
  mobileNavOpen: boolean;
  onSetMobileNavOpen: (open: boolean) => void;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
  renderMobileHeader?: (props: MobileHeaderProps) => ReactNode;
  renderMobileDrawer?: (props: MobileDrawerProps) => ReactNode;
  renderSafeAreaWrapper?: (props: MobileSafeAreaProps) => ReactNode;
  children: ReactNode;
}
