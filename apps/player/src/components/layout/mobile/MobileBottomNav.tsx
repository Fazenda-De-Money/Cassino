"use client";

import { Compass, Gamepad2, Heart, UserCircle } from "lucide-react";
import Link from "next/link";
import type { ShellNavHref } from "@/components/layout/shell-contracts";

const HIDE_BOTTOM_NAV_PREFIXES = [
  "/demos/",
  "/jogos/arcade/",
  "/simulation/",
  "/mobile-shell-preview/",
  "/login",
  "/register",
  "/recover",
] as const;

const BOTTOM_NAV_ITEMS: readonly {
  id: string;
  href: ShellNavHref;
  label: string;
  Icon: typeof Compass;
}[] = [
  { id: "home", href: "/", label: "Início", Icon: Compass },
  { id: "games", href: "/catalog", label: "Jogos", Icon: Gamepad2 },
  { id: "favorites", href: "/catalog?filter=favorites", label: "Favoritos", Icon: Heart },
  { id: "account", href: "/account", label: "Conta", Icon: UserCircle },
];

export function shouldHideMobileBottomNav(pathname: string): boolean {
  return HIDE_BOTTOM_NAV_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function MobileBottomNav({ pathname }: { pathname: string }) {
  if (shouldHideMobileBottomNav(pathname)) {
    return null;
  }

  return (
    <nav
      aria-label="Navegação móvel inferior"
      data-testid="mobile-bottom-nav"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <ul className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2 py-1.5">
        {BOTTOM_NAV_ITEMS.map(({ id, href, label, Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : href.startsWith("/account")
                ? pathname.startsWith("/account")
                : pathname === href || (href === "/catalog" && pathname === "/catalog");
          return (
            <li key={id}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors duration-[var(--motion-instant,120ms)] ${
                  active
                    ? "bg-[var(--surface-elevated)] text-[var(--primary)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
