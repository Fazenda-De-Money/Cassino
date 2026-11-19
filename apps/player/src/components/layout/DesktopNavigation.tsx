"use client";

import Link from "next/link";
import { useRef } from "react";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import type { DesktopNavigationProps } from "@/components/layout/shell-contracts";
import { cn } from "@/lib/cn";

/** Barra horizontal de navegação principal (>= 1024 px, 48 px, linha única, sem sidebar/rail). */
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
        <ul className="flex h-12 w-full flex-nowrap items-center gap-1 min-[1180px]:gap-2">
          {items.map((item, index) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(`${item.href}/`));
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
                    "inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-[13px] font-semibold transition-colors duration-150 min-[1180px]:px-3.5 min-[1180px]:text-sm",
                    active
                      ? "bg-[var(--card)] text-[var(--foreground)] shadow-[inset_0_-2px_0_var(--primary)]"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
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
