"use client";

import { Moon, Search, Sun } from "lucide-react";
import Link from "next/link";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { NotificationBell } from "@/components/layout/NotificationBell";
import type { DesktopHeaderProps } from "@/components/layout/shell-contracts";
import { EsmeraldaBrandMark } from "@/components/ui/EsmeraldaBrandMark";
import { IconButton } from "@/components/ui/IconButton";

export function DesktopHeader({
  actor,
  theme,
  onToggleTheme,
  onLogout,
}: DesktopHeaderProps) {
  return (
    <header
      data-testid="desktop-header"
      className="hidden border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-md lg:block"
    >
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <EsmeraldaBrandMark variant="full" href="/" />
          <span
            data-testid="homologation-badge"
            className="hidden rounded-full border border-[var(--border-gold)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-gold)] lg:inline-flex"
          >
            Homologação · FCRED · Sem dinheiro real
          </span>
        </div>

        <form
          action="/catalog"
          method="get"
          role="search"
          aria-label="Buscar jogos"
          className="hidden max-w-sm flex-1 md:block"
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
              placeholder="Buscar jogos e experiências..."
              className="min-h-11 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-9 pr-4 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-colors focus:border-[var(--primary)] focus:outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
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
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] transition-colors duration-[var(--motion-instant,120ms)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-4 text-sm font-bold text-[#07110D] transition-colors duration-[var(--motion-instant,120ms)] hover:opacity-90"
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
