"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { BRAND } from "@/config/brand";
import { HamburgerButton } from "./HamburgerButton";
import type { MobileHeaderProps } from "./types";

/**
 * Cabeçalho mobile/tablet (< 1024px) alinhado à identidade Esmeralda Clássica (Proposta A).
 * Mantém altura responsiva (56px mobile / 60px tablet / 44px short landscape), alvos >= 44px
 * e recolhimento seguro do wordmark apenas abaixo de 360px.
 */
export function MobileHeader({
  brandHref = "#main-content",
  brandTitle = BRAND.name,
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
        "cz-mobile-surface cz-mobile-header cz-mobile-only cz-px-safe sticky top-0 flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-md lg:hidden",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 min-[390px]:gap-2">
        <HamburgerButton
          open={drawerOpen}
          controlsId={drawerId}
          onToggle={onToggleDrawer}
          buttonRef={hamburgerRef}
        />

        <Link
          href={brandHref}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-1 text-[var(--foreground)] hover:opacity-95"
        >
          <img
            src={BRAND.assets.symbolNav}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 object-contain"
          />
          <span className="truncate text-sm font-bold tracking-tight text-[var(--foreground)]">
            {brandTitle}
          </span>
        </Link>
      </div>

      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
