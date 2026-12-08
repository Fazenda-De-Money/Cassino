"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import type { DesktopNavigationProps } from "@/components/layout/shell-contracts";

export function DesktopNavigation({
  items,
  pathname,
  ariaLabel = "Navegação principal",
}: DesktopNavigationProps) {
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLAnchorElement>) {
    if (event.key === "Home") {
      event.preventDefault();
      linkRefs.current[0]?.focus();
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      linkRefs.current[items.length - 1]?.focus();
      return;
    }
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (index + delta + items.length) % items.length;
    linkRefs.current[nextIdx]?.focus();
  }

  return (
    <nav
      aria-label={ariaLabel}
      data-testid="desktop-navigation"
      className="hidden border-b border-[var(--border)] bg-[var(--surface)]/80 md:block"
    >
      <ul className="mx-auto flex max-w-7xl items-center justify-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
        {items.map((item, idx) => {
          const cleanHref = item.href.split("?")[0] ?? item.href;
          const isExact = !item.href.includes("?") && pathname === cleanHref;
          const isNested =
            cleanHref !== "/" &&
            cleanHref !== "/catalog" &&
            !item.href.includes("?") &&
            pathname.startsWith(`${cleanHref}/`);
          const active = isExact || isNested;

          return (
            <li key={item.id} className="shrink-0">
              <Link
                ref={(el) => {
                  linkRefs.current[idx] = el;
                }}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                className={`inline-flex min-h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-[var(--motion-instant,120ms)] ${
                  active
                    ? "bg-[var(--primary)]/15 font-semibold text-[var(--primary)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
