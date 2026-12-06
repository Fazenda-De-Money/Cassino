"use client";

import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useRef, useState } from "react";
import {
  EMERALD_DESKTOP_NAV_ITEMS,
  EMERALD_NAV_GROUPS,
  EmeraldCategoryRail,
  EmeraldMobileHero,
  EmeraldMobileShowcase,
  MobileDrawer,
  MobileHeader,
  MobileSafeArea,
  type EmeraldCategoryKey,
} from "@/components/layout/mobile";
import { useUiStore } from "@/stores/ui-store";

export default function MobileShellPreviewPage() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const drawerOpen = useUiStore((s) => s.mobileNavOpen);
  const setDrawerOpen = useUiStore((s) => s.setMobileNavOpen);
  const [category, setCategory] = useState<EmeraldCategoryKey>("all");
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:inline-flex focus:min-h-11 focus:min-w-11 focus:items-center focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:text-sm focus:font-bold focus:text-[var(--primary-foreground)]"
      >
        Ir para o conteúdo
      </a>

      <div
        id="mobile-preview-shell"
        className="cz-mobile-surface cz-min-h-dvh flex flex-col bg-[var(--background)] text-[var(--foreground)]"
      >
        <div
          role="note"
          className="cz-pt-safe-compact cz-px-safe cz-short-landscape-compact flex min-h-7 items-center justify-center bg-[var(--regulatory-bar-bg)] pb-1 text-center text-[11px] font-semibold tracking-[0.01em] text-[var(--regulatory-bar-fg)] sm:text-xs"
        >
          Ambiente experimental CORE_ZERO com créditos fictícios FCRED · Sem dinheiro real · Demonstração educacional.
        </div>

        <MobileHeader
          drawerOpen={drawerOpen}
          drawerId="mobile-shell-drawer"
          onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
          hamburgerRef={hamburgerRef}
          actions={
            <>
              <Link
                href="/login"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--popover)] px-2 text-xs font-bold text-[var(--foreground)] hover:opacity-90 min-[390px]:px-3.5 min-[390px]:text-sm"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-[var(--primary)] px-2 text-xs font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] min-[390px]:px-3.5 min-[390px]:text-sm"
              >
                Criar Conta
              </Link>
            </>
          }
        />

        {/* Handoff explícito para navegação horizontal T3 a partir de 1024px (Zero Left Rail) */}
        <header
          data-testid="desktop-t3-handoff-header"
          aria-label="Cabeçalho desktop Esmeralda Clássica"
          className="sticky top-0 z-[30] hidden bg-[var(--card)] lg:block"
        >
          <div className="h-16 border-b border-[var(--border)]">
            <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between gap-4 px-6">
              <Link
                href="/"
                className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-md pr-2 text-[var(--foreground)]"
              >
                <span
                  aria-hidden="true"
                  className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-[15px] font-extrabold text-[#06180e]"
                >
                  ◆
                </span>
                <span className="text-[22px] font-normal tracking-[-0.02em]">
                  core<strong className="font-bold">zero</strong>
                  <span className="font-extrabold text-[var(--primary)]">.</span>
                </span>
              </Link>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--popover)] px-4 text-sm font-bold text-[var(--foreground)]"
                >
                  Entrar
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
                >
                  Criar Conta
                </Link>
                <button
                  type="button"
                  aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                  onClick={toggleTheme}
                  className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                >
                  {theme === "dark" ? (
                    <Sun aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Moon aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <nav aria-label="Navegação horizontal Esmeralda" className="h-12 border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="mx-auto flex h-full max-w-[1120px] items-center justify-center gap-1 px-6">
              {EMERALD_DESKTOP_NAV_ITEMS.map((item, idx) => (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={idx === 0 ? "page" : undefined}
                  className={
                    idx === 0
                      ? "inline-flex min-h-11 items-center whitespace-nowrap rounded-md bg-[var(--primary)] px-3 text-xs font-bold uppercase tracking-[0.03em] text-[var(--primary-foreground)] min-[1180px]:px-4 min-[1180px]:text-[13px]"
                      : "inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 text-xs font-bold uppercase tracking-[0.03em] text-[var(--muted-foreground)] hover:bg-[var(--popover)] hover:text-[var(--foreground)] min-[1180px]:px-4 min-[1180px]:text-[13px]"
                  }
                >
                  <span className="min-[1180px]:hidden">{item.shortLabel}</span>
                  <span className="hidden min-[1180px]:inline">{item.label}</span>
                </Link>
              ))}
            </div>
          </nav>
        </header>

        <EmeraldMobileHero />

        <EmeraldCategoryRail activeCategory={category} onSelectCategory={setCategory} />

        <MobileSafeArea
          as="main"
          id="main-content"
          bottom
          className="mx-auto w-full max-w-[1120px] flex-1"
        >
        <EmeraldMobileShowcase
          category={category}
          onCategoryChange={setCategory}
          inertTargetId="mobile-preview-shell"
        />
        <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="min-w-0">
            <strong className="block text-sm font-extrabold text-[var(--foreground)]">
              Portfólio Experimental (8 Interfaces)
            </strong>
            <span className="text-xs text-[var(--muted-foreground)]">
              Palcos simplificados + demonstrações visuais Mines, Roda, Crash e Anel Jackpot.
            </span>
          </div>
          <Link
            href="/mobile-shell-preview/portfolio"
            data-testid="open-portfolio-10d1-link"
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[var(--primary)] px-4 text-xs font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
          >
            Abrir Portfólio
          </Link>
        </div>
        </MobileSafeArea>

        <footer className="border-t border-[var(--border)] bg-[var(--card)] py-6">
          <div className="cz-px-safe cz-pb-safe mx-auto grid max-w-[1120px] gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <span className="text-[22px] font-normal tracking-[-0.02em] text-[var(--foreground)]">
                core<strong className="font-bold">zero</strong>
                <span className="font-extrabold text-[var(--primary)]">.</span>
              </span>
              <p className="mt-2 max-w-[38ch] text-[13px] text-[var(--muted-foreground)]">
                Demonstração visual interativa com créditos fictícios FCRED sem valor monetário.
              </p>
            </div>
            <div>
              <strong className="mb-1.5 block text-[13px] uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
                Modelos
              </strong>
              <Link href="/simulation/roulette_eu" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Roleta Europeia
              </Link>
              <Link href="/simulation/slots_3x1" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Cilindros 3×1
              </Link>
              <Link href="/simulation/dice" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Dado D6 &amp; Cara ou Coroa
              </Link>
            </div>
            <div>
              <strong className="mb-1.5 block text-[13px] uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
                Transparência
              </strong>
              <Link href="/verification" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Regras Probabilísticas
              </Link>
              <Link href="/history" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Auditoria de Rodadas
              </Link>
              <Link href="/settings" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:underline">
                Limites Educacionais
              </Link>
            </div>
          </div>
        </footer>
      </div>

      <MobileDrawer
        id="mobile-shell-drawer"
        open={drawerOpen}
        groups={EMERALD_NAV_GROUPS}
        currentPath="#main-content"
        inertTargetId="mobile-preview-shell"
        returnFocusRef={hamburgerRef}
        onClose={() => setDrawerOpen(false)}
        authSlot={
          <>
            <Link
              href="/login"
              className="flex min-h-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--popover)] text-sm font-bold text-[var(--foreground)]"
            >
              Entrar
            </Link>
            <Link
              href="/register"
              className="flex min-h-11 items-center justify-center rounded-md bg-[var(--primary)] text-sm font-bold text-[var(--primary-foreground)]"
            >
              Criar Conta
            </Link>
          </>
        }
        footerSlot={
          <div className="flex items-center justify-between gap-2">
            <span>Créditos fictícios FCRED</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)]"
            >
              {theme === "dark" ? (
                <>
                  <Sun aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Tema Claro</span>
                </>
              ) : (
                <>
                  <Moon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Tema Escuro</span>
                </>
              )}
            </button>
          </div>
        }
      />
    </>
  );
}
