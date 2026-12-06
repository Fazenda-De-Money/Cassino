"use client";

import Link from "next/link";
import { useRef } from "react";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import type { DesktopNavigationProps } from "@/components/layout/shell-contracts";
import { cn } from "@/lib/cn";

/** Barra horizontal centrada Esmeralda Clássica (>= 1024 px, 48 px, sem sidebar/rail). */
export function DesktopNavigation({
  items,
  pathname,
  ariaLabel = "Navegação principal desktop",
}: DesktopNavigationProps) {
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLAnchorElement>) {
    if (items.length === 0) return;
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % items.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = items.length - 1;

    if (nextIndex >= 0) {
      event.preventDefault();
      linkRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <nav
      aria-label={ariaLabel}
      data-shell-nav="desktop-horizontal"
      className="relative z-[var(--z-subnav)] hidden h-12 border-b border-[var(--border)] bg-[var(--surface)] lg:block"
    >
      <ResponsiveContainer className="flex h-full items-center">
        <ul className="flex h-12 w-full flex-nowrap items-center justify-center gap-1 min-[1180px]:gap-1.5">
          {items.map((item, index) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" &&
                item.href !== "/simulation" &&
                pathname.startsWith(`${item.href}/`));
            const hasDistinctCompactLabel = item.shortLabel !== item.desktopLabel;
            return (
              <li key={item.id} className="shrink-0">
                <Link
                  ref={(el) => {
                    linkRefs.current[index] = el;
                  }}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  className={cn(
                    "relative inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-md px-3 text-xs font-bold uppercase tracking-[0.04em] transition-colors duration-150 min-[1180px]:px-4 min-[1180px]:text-[13px]",
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--foreground)] after:absolute after:inset-x-2.5 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[var(--primary)]"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--popover)] hover:text-[var(--foreground)]",
                  )}
                >
                  {hasDistinctCompactLabel ? (
                    <>
                      <span className="min-[1180px]:hidden">{item.shortLabel}</span>
                      <span className="hidden min-[1180px]:inline">{item.desktopLabel}</span>
                    </>
                  ) : (
                    <span>{item.desktopLabel}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </ResponsiveContainer>
    </nav>
  );
}
