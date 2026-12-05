import type { ReactNode, RefObject } from "react";

export const MOBILE_DRAWER_BREAKPOINT_PX = 1024 as const;
export const SHORT_LANDSCAPE_MAX_HEIGHT_PX = 450 as const;

export type MobileViewportTier = "mobile" | "tablet" | "desktop-handoff";

export interface MobileNavItem {
  id: string;
  href: string;
  label: string;
  shortLabel?: string;
}

export interface MobileNavGroup {
  id: string;
  heading: string;
  items: MobileNavItem[];
}

export interface MobileSafeAreaProps {
  as?: "div" | "main" | "section" | "header" | "aside";
  top?: boolean;
  bottom?: boolean;
  horizontal?: boolean;
  fullViewport?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
}

export interface HamburgerButtonProps {
  open: boolean;
  controlsId: string;
  onToggle: () => void;
  ariaLabelOpen?: string;
  ariaLabelClose?: string;
  className?: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

export interface MobileHeaderProps {
  brandHref?: string;
  brandBadge?: string;
  brandTitle?: string;
  drawerOpen: boolean;
  drawerId: string;
  onToggleDrawer: () => void;
  hamburgerRef?: RefObject<HTMLButtonElement | null>;
  actions?: ReactNode;
  className?: string;
}

export interface MobileDrawerProps {
  id: string;
  open: boolean;
  title?: string;
  groups: MobileNavGroup[];
  currentPath: string;
  inertTargetId?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  authSlot?: ReactNode;
  footerSlot?: ReactNode;
}

export interface MobileFilterSheetProps {
  id: string;
  open: boolean;
  title: string;
  summaryText?: string;
  inertTargetId?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onClear?: () => void;
  onApply?: () => void;
  clearLabel?: string;
  applyLabel?: string;
  children: ReactNode;
}
