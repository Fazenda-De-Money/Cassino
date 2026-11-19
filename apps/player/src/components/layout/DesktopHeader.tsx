"use client";

import { Activity, LogOut, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import type { DesktopHeaderProps } from "@/components/layout/shell-contracts";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";

/** Cabeçalho desktop sticky (barra experimental 36 px + barra principal 64 px) para >= 1024 px. */
export function DesktopHeader({
  actor,
  servicesSummary,
  theme,
  onToggleTheme,
  onLogout,
}: DesktopHeaderProps) {
  return (
    <header
      data-shell-header="desktop"
      className="sticky top-0 z-[var(--z-header)] hidden bg-[var(--card)] lg:block"
    >
      <div
        role="note"
        className="flex min-h-9 items-center border-b border-[var(--border)] bg-[var(--regulatory-bar-bg)] px-4 py-1.5 text-center text-xs text-[var(--regulatory-bar-fg)]"
      >
        <ResponsiveContainer className="text-center">
          Ambiente experimental CORE_ZERO · Exclusivo em loopback local · Créditos fictícios{" "}
          <strong>FCRED</strong> (sem dinheiro real, sem apostas monetárias)
        </ResponsiveContainer>
      </div>

      <div
        data-shell-header-main="desktop"
        className="h-16 border-b border-[var(--border)] bg-[var(--card)] shadow-[var(--elev-1)]"
      >
        <ResponsiveContainer className="flex h-full items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-md pr-2 text-[var(--foreground)] hover:opacity-95"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-[var(--primary)] font-mono text-sm font-semibold text-[var(--primary-foreground)]"
            >
              C0
            </span>
            <span className="flex flex-col">
              <span className="text-base font-semibold leading-tight text-[var(--foreground)]">
                CORE_ZERO Player
              </span>
              <span className="font-mono text-[11px] leading-tight text-[var(--muted-foreground)]">
                Loopback · FCRED
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/help#servicos"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] tabular-nums transition-colors duration-150 hover:bg-[var(--muted)]"
            >
              <Activity aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>
                {servicesSummary
                  ? `${servicesSummary.onlineCount}/${servicesSummary.total} portas`
                  : "Portas locais"}
              </span>
            </Link>

            <Button
              variant="secondary"
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              onClick={onToggleTheme}
            >
              {theme === "dark" ? (
                <Sun aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4" />
              )}
              <span>{theme === "dark" ? "Tema claro" : "Tema escuro"}</span>
            </Button>

            {actor ? (
              <div className="flex items-center gap-2">
                <Link href="/profile" className="inline-flex min-h-11 items-center rounded-md px-1">
                  <ConnectivityBadge status="ONLINE" label={actor.displayName} />
                </Link>
                <Button variant="ghost" onClick={onLogout} aria-label="Encerrar sessão">
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  <span>Sair</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:bg-[var(--popover)]"
                >
                  Entrar
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] transition-opacity duration-150 hover:opacity-90"
                >
                  Cadastro
                </Link>
              </div>
            )}
          </div>
        </ResponsiveContainer>
      </div>
    </header>
  );
}
