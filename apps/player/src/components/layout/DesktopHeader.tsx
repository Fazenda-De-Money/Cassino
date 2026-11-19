"use client";

import { LogOut, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import type { DesktopHeaderProps } from "@/components/layout/shell-contracts";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";

/** Cabeçalho desktop Esmeralda Clássica (faixa discreta + barra 64 px) para >= 1024 px. */
export function DesktopHeader({
  actor,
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
        className="flex min-h-7 items-center justify-center bg-[var(--regulatory-bar-bg)] px-4 py-1 text-center text-xs font-semibold tracking-[0.01em] text-[var(--regulatory-bar-fg)]"
      >
        Ambiente experimental CORE_ZERO com créditos fictícios FCRED · Sem dinheiro real · Demonstração educacional.
      </div>

      <div
        data-shell-header-main="desktop"
        className="h-16 border-b border-[var(--border)] bg-[var(--card)]"
      >
        <ResponsiveContainer className="flex h-full items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="corezero início"
            className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-md pr-2 text-[var(--foreground)] hover:opacity-95"
          >
            <span
              aria-hidden="true"
              className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-[15px] font-extrabold text-[#06180e]"
            >
              ◆
            </span>
            <span className="text-[22px] font-normal tracking-[-0.02em] text-[var(--foreground)]">
              core<strong className="font-bold">zero</strong>
              <span className="font-extrabold text-[var(--primary)]">.</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {actor ? (
              <>
                <Link href="/profile" className="inline-flex min-h-11 items-center rounded-md px-1">
                  <ConnectivityBadge status="ONLINE" label={actor.displayName} />
                </Link>
                <Button variant="ghost" onClick={onLogout} aria-label="Encerrar sessão">
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  <span>Sair</span>
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--popover)] px-4 text-sm font-bold text-[var(--foreground)] transition-colors duration-150 hover:opacity-90"
                >
                  Entrar
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
                >
                  Criar Conta
                </Link>
              </>
            )}

            <Button
              variant="secondary"
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              onClick={onToggleTheme}
              className="w-11 rounded-full bg-[var(--popover)] px-0"
            >
              {theme === "dark" ? (
                <Sun aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4" />
              )}
            </Button>

            <Link
              href="/help"
              aria-label="Central educacional"
              className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--popover)] text-sm font-bold text-[var(--foreground)] transition-colors duration-150 hover:opacity-90"
            >
              ?
            </Link>
          </div>
        </ResponsiveContainer>
      </div>
    </header>
  );
}
