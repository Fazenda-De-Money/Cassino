"use client";

import { ArrowLeft, Moon, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import { Button } from "@/components/ui/Button";
import { useUiStore } from "@/stores/ui-store";

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  children: ReactNode;
  footerLinks?: ReactNode;
}

/** Composição dedicada Esmeralda Clássica para Login, Cadastro e Recuperação de Acesso. */
export function AuthLayout({
  title,
  subtitle,
  badgeText = "Identidade Sintética · PAM",
  children,
  footerLinks,
}: AuthLayoutProps) {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-[var(--background)] text-[var(--foreground)]">
      <div
        role="note"
        className="relative z-[var(--z-header)] flex min-h-7 items-center justify-center bg-[var(--regulatory-bar-bg)] px-4 py-1 text-center text-xs font-semibold tracking-[0.01em] text-[var(--regulatory-bar-fg)]"
      >
        Ambiente experimental CORE_ZERO · FCRED fictício sem valor monetário · Contexto separado da administração.
      </div>

      <header className="relative z-[var(--z-header)] h-16 border-b border-[var(--border)] bg-[var(--card)]">
        <ResponsiveContainer className="flex h-full items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="corezero início"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-md pr-2 text-[var(--foreground)] hover:opacity-95"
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

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Explorar</span>
            </Link>
            <Button
              variant="secondary"
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              onClick={toggleTheme}
              className="w-11 rounded-full bg-[var(--popover)] px-0"
            >
              {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
            </Button>
          </div>
        </ResponsiveContainer>
      </header>

      <main id="main-content" tabIndex={-1} className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-8 sm:py-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <picture className="block h-full w-full">
            <source
              type="image/avif"
              srcSet="/art/emerald/opt/hero-emerald-768.avif 768w, /art/emerald/opt/hero-emerald-1376.avif 1376w"
              sizes="100vw"
            />
            <source
              type="image/webp"
              srcSet="/art/emerald/opt/hero-emerald-768.webp 768w, /art/emerald/opt/hero-emerald-1376.webp 1376w"
              sizes="100vw"
            />
            <img
              src="/art/emerald/hero-emerald.jpg"
              alt=""
              width={1376}
              height={768}
              decoding="async"
              className="h-full w-full object-cover opacity-15 blur-[2px] saturate-75"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-b from-[var(--background)]/80 via-[var(--background)]/92 to-[var(--background)]" />
        </div>

        <div className="relative z-[var(--z-content)] w-full max-w-[480px] space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]/95 p-6 shadow-[var(--elev-2)] backdrop-blur-sm sm:p-8">
            <div className="mb-6 space-y-2 border-b border-[var(--border)] pb-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-3 py-1 text-xs font-semibold text-[var(--primary)]">
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{badgeText}</span>
              </span>
              <h1 className="pt-1 text-2xl font-bold tracking-tight text-[var(--foreground)]">{title}</h1>
              <p className="text-sm text-[var(--muted-foreground)]">{subtitle}</p>
            </div>

            {children}
          </div>

          {footerLinks ? (
            <div className="text-center text-sm text-[var(--muted-foreground)]">{footerLinks}</div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
