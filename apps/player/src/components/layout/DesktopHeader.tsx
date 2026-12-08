"use client";

import { Moon, Search, Sun } from "lucide-react";
import Link from "next/link";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { NotificationBell } from "@/components/layout/NotificationBell";
import type { DesktopHeaderProps } from "@/components/layout/shell-contracts";
import { EsmeraldaBrandMark } from "@/components/ui/EsmeraldaBrandMark";
import { IconButton } from "@/components/ui/IconButton";
import { cn } from "@/lib/cn";

const HEADER_NAV_LINKS = [
  { id: "home", href: "/", label: "Início" },
  { id: "games", href: "/catalog", label: "Jogos" },
  { id: "favorites", href: "/catalog?filter=favorites", label: "Favoritos" },
  { id: "account", href: "/account", label: "Minha conta" },
] as const;

function isHeaderNavActive(id: (typeof HEADER_NAV_LINKS)[number]["id"], pathname?: string): boolean {
  if (!pathname) return false;
  if (id === "home") return pathname === "/";
  if (id === "games") return pathname === "/catalog";
  if (id === "account") return pathname.startsWith("/account");
  return false;
}

export function DesktopHeader({
  actor,
  theme,
  pathname,
  onToggleTheme,
  onLogout,
}: DesktopHeaderProps) {
  return (
    <header
      data-testid="desktop-header"
      className="sticky top-0 z-[var(--z-header)] hidden border-b border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-md lg:block"
    >
      <div className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-center gap-5">
          <EsmeraldaBrandMark variant="full" href="/" />
          <nav aria-label="Navegação principal" className="flex items-center gap-1">
            {HEADER_NAV_LINKS.map((item) => {
              const active = isHeaderNavActive(item.id, pathname);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors duration-[var(--motion-instant,120ms)]",
                    active
                      ? "border-[var(--pill-active-border)]/45 bg-[var(--pill-active-bg)] font-semibold text-[var(--pill-active-fg)]"
                      : "border-transparent text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <form
            action="/catalog"
            method="get"
            role="search"
            aria-label="Buscar jogos"
            className="w-52 xl:w-64"
          >
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--muted-foreground)]"
              />
              <input
                type="search"
                name="q"
                aria-label="Buscar jogos"
                placeholder="Buscar jogos"
                className="min-h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-9 pr-3 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-colors focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </form>

          <IconButton
            label={theme === "dark" ? "Alternar para tema claro" : "Alternar para tema escuro"}
            variant="ghost"
            icon={
              theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )
            }
            onClick={onToggleTheme}
          />

          <NotificationBell actor={actor} />

          {actor ? (
            <AccountMenu actor={actor} onLogout={onLogout} />
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border border-[var(--border)] px-3.5 text-sm font-semibold text-[var(--foreground)] transition-colors duration-[var(--motion-instant,120ms)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[var(--primary)] px-3.5 text-sm font-bold text-[#0b1411] transition-colors duration-[var(--motion-instant,120ms)] hover:bg-[var(--primary-hover)]"
              >
                Criar Conta
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
