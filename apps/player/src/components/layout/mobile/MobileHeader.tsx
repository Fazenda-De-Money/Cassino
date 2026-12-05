"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { HamburgerButton } from "./HamburgerButton";
import type { MobileHeaderProps } from "./types";

/**
 * Sticky mobile/tablet top header rendered strictly below 1024px (`lg:hidden`).
 * Adapts height across mobile (56px), tablet (60px), and short landscape (44px)
 * while preserving >=44px tap targets and 320px safe brand truncation.
 */
export function MobileHeader({
  brandHref = "#main-content",
  brandBadge = "C0",
  brandTitle = "CORE_ZERO",
  drawerOpen,
  drawerId,
  onToggleDrawer,
  hamburgerRef,
  actions,
  className,
}: MobileHeaderProps) {
  return (
    <header
      aria-label="Cabeçalho mobile"
      className={cn(
        "cz-mobile-surface cz-mobile-header cz-mobile-only cz-px-safe sticky top-0 flex w-full items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] lg:hidden",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <HamburgerButton
          open={drawerOpen}
          controlsId={drawerId}
          onToggle={onToggleDrawer}
          buttonRef={hamburgerRef}
        />

        <Link
          href={brandHref}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-1.5 font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--primary)] font-mono text-xs font-semibold text-[var(--primary-foreground)]">
            {brandBadge}
          </span>
          <span className="cz-brand-text truncate text-sm tracking-tight">
            {brandTitle}
          </span>
        </Link>
      </div>

      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
