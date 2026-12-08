"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { HamburgerButton } from "./HamburgerButton";
import type { MobileHeaderProps } from "./types";

/**
 * Cabeçalho mobile/tablet (< 1024px) alinhado à identidade Esmeralda Clássica (Proposta A).
 * Mantém altura responsiva (56px mobile / 60px tablet / 44px short landscape), alvos >= 44px
 * e recolhimento seguro do wordmark apenas abaixo de 360px.
 */
export function MobileHeader({
  brandHref = "#main-content",
  brandBadge = "◆",
  brandTitle = "Esmeralda Bet",
  drawerOpen,
  drawerId,
  onToggleDrawer,
  hamburgerRef,
  actions,
  className,
}: MobileHeaderProps) {
  const isDefaultBrand = brandTitle === "Esmeralda Bet";

  return (
    <header
      aria-label="Cabeçalho mobile"
      className={cn(
        "cz-mobile-surface cz-mobile-header cz-mobile-only cz-px-safe sticky top-0 flex w-full items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] lg:hidden",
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
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-0.5 text-[var(--foreground)] hover:opacity-95 min-[390px]:gap-2 min-[390px]:px-1"
        >
          <span
            aria-hidden="true"
            className="inline-grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-[15px] font-extrabold text-[#06180e]"
          >
            {brandBadge}
          </span>
          {isDefaultBrand ? (
            <>
              <span className="cz-brand-text shrink-0 whitespace-nowrap text-[19px] font-normal tracking-[-0.02em]">
                core<strong className="font-bold">zero</strong>
                <span className="font-extrabold text-[var(--primary)]">.</span>
              </span>
              <span className="sr-only min-[360px]:hidden">Esmeralda Bet</span>
            </>
          ) : (
            <span className="cz-brand-text truncate text-base font-semibold tracking-tight">
              {brandTitle}
            </span>
          )}
        </Link>
      </div>

      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
