"use client";

import { useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import {
  MobileDrawer,
  MobileFilterSheet,
  MobileHeader,
  MobileSafeArea,
  type MobileNavGroup,
} from "@/components/layout/mobile";
import { Button } from "@/components/ui/Button";
import { useUiStore } from "@/stores/ui-store";

const PREVIEW_NAV_GROUPS: MobileNavGroup[] = [
  {
    id: "lab",
    heading: "Laboratório FCRED",
    items: [
      { id: "shell", href: "#main-content", label: "Visão Shell Mobile/Tablet", shortLabel: "Shell" },
      { id: "controls", href: "#preview-controls", label: "Controles Responsivos", shortLabel: "Controles" },
      { id: "slots", href: "#preview-grid", label: "Grade Estrutural", shortLabel: "Grade" },
    ],
  },
  {
    id: "specs",
    heading: "Fronteira de Integração",
    items: [
      { id: "handoff", href: "#preview-footer", label: "Contrato Terminal 3", shortLabel: "Contrato" },
    ],
  },
];

const PLACEHOLDER_SLOTS = ["SLOT 01", "SLOT 02", "SLOT 03", "SLOT 04", "SLOT 05", "SLOT 06"];

export default function MobileShellPreviewPage() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const drawerOpen = useUiStore((s) => s.mobileNavOpen);
  const setDrawerOpen = useUiStore((s) => s.setMobileNavOpen);
  const [filterOpen, setFilterOpen] = useState(false);

  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:inline-flex focus:min-h-11 focus:min-w-11 focus:items-center focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:text-sm focus:font-semibold focus:text-[var(--primary-foreground)]"
      >
        Pular para o conteúdo principal
      </a>

      <div id="mobile-preview-shell" className="cz-mobile-surface cz-min-h-dvh flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        <aside
          aria-label="Aviso experimental estático"
          className="cz-pt-safe-compact cz-px-safe cz-short-landscape-compact border-b border-[var(--border)] bg-[var(--regulatory-bar-bg)] pb-1.5 text-center text-xs text-[var(--regulatory-bar-fg)]"
        >
          CORE_ZERO Preview Isolado (`:3304`) · Créditos Fictícios FCRED · Sem Serviços Conectados
        </aside>

        <MobileHeader
          drawerOpen={drawerOpen}
          drawerId="mobile-shell-drawer"
          onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
          hamburgerRef={hamburgerRef}
          actions={
            <>
              <Button
                variant="secondary"
                aria-label="Tema claro ou escuro"
                onClick={toggleTheme}
                className="min-h-11 min-w-11 px-3"
              >
                Tema
              </Button>
              <Button
                variant="primary"
                onClick={() => setDrawerOpen(true)}
                className="cz-short-landscape-hide min-h-11 min-w-11 px-3 lg:hidden"
              >
                Menu
              </Button>
            </>
          }
        />

        {/* Handoff explícito para T3 Horizontal Nav (>= 1024px) — Zero Left Rail */}
        <header
          data-testid="desktop-t3-handoff-header"
          aria-label="Handoff navegação horizontal Terminal 3"
          className="hidden h-16 border-b border-[var(--border)] bg-[var(--card)] lg:block"
        >
          <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between px-6">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary)] font-mono text-xs font-semibold text-[var(--primary-foreground)]">
                C0
              </span>
              <span className="text-sm font-semibold">CORE_ZERO · Handoff Desktop T3 (&gt;= 1024px)</span>
            </div>
            <nav aria-label="Navegação horizontal simulada T3" className="flex items-center gap-2">
              {PREVIEW_NAV_GROUPS[0]?.items.map((item, idx) => (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={idx === 0 ? "page" : undefined}
                  className={
                    idx === 0
                      ? "inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-3.5 text-sm font-semibold text-[var(--primary-foreground)]"
                      : "inline-flex min-h-11 items-center rounded-md px-3.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
                  }
                >
                  {item.shortLabel}
                </a>
              ))}
              <Button
                variant="secondary"
                aria-label="Tema claro ou escuro"
                onClick={toggleTheme}
                className="min-h-11 min-w-11 px-3"
              >
                Tema ({theme})
              </Button>
            </nav>
          </div>
        </header>

        <MobileSafeArea
          as="main"
          id="main-content"
          bottom
          className="mx-auto w-full flex-1 pt-4 min-[1180px]:max-w-[1120px]"
        >
          <section
            aria-label="Banner informativo do shell mobile e tablet"
            className="cz-short-landscape-compact mb-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)]"
          >
            <h1 className="text-xl font-semibold leading-tight text-[var(--foreground)]">
              AppShell Mobile &amp; Tablet (`&lt; 1024px`)
            </h1>
            <p className="mt-1 max-w-[65ch] text-sm text-[var(--muted-foreground)]">
              Hambúrguer, Drawer e Safe Areas ativos abaixo de 1024px; acima de 1024px cede integralmente à navegação horizontal T3 sem rail lateral.
            </p>
          </section>

          <section
            id="preview-controls"
            aria-label="Controles de busca e folha genérica"
            className="mb-4 flex flex-wrap items-end gap-2"
          >
            <div className="min-w-[200px] flex-1">
              <label
                htmlFor="preview-search"
                className="mb-1 block text-xs font-semibold text-[var(--muted-foreground)]"
              >
                Campo de entrada acessível (fonte mínima 16px)
              </label>
              <input
                id="preview-search"
                type="search"
                placeholder="Placeholder busca responsiva..."
                className="min-h-12 w-full rounded-md border border-[var(--input)] bg-[var(--muted)] px-3 text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
              />
            </div>

            <Button
              ref={filterBtnRef}
              variant="secondary"
              onClick={() => setFilterOpen(true)}
              className="cz-mobile-only min-h-12 min-w-28 px-4 lg:hidden"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Filtros</span>
            </Button>
          </section>

          <section
            id="preview-grid"
            aria-label="Placeholders estruturais responsivos"
            className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 min-[1180px]:grid-cols-6"
          >
            {PLACEHOLDER_SLOTS.map((slot) => (
              <div
                key={slot}
                className="flex min-h-28 flex-col justify-between rounded-lg border border-dashed border-[var(--border)] bg-[var(--card)] p-3"
              >
                <span className="font-mono text-xs font-semibold text-[var(--primary)]">{slot}</span>
                <span className="text-xs text-[var(--muted-foreground)]">Placeholder estrutural</span>
              </div>
            ))}
          </section>

          <footer
            id="preview-footer"
            className="mt-6 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]"
          >
            Shell preview isolado Terminal 4 · Sem `MobileBottomNav` global · Sem Left Rail `76px`
          </footer>
        </MobileSafeArea>
      </div>

      <MobileDrawer
        id="mobile-shell-drawer"
        open={drawerOpen}
        groups={PREVIEW_NAV_GROUPS}
        currentPath="#main-content"
        inertTargetId="mobile-preview-shell"
        returnFocusRef={hamburgerRef}
        onClose={() => setDrawerOpen(false)}
        footerSlot="Terminal 4 · Mobile & Tablet AppShell · FCRED Loopback"
      />

      <MobileFilterSheet
        id="mobile-generic-filter-sheet"
        open={filterOpen}
        title="Folha Genérica de Filtros (Visual)"
        summaryText="Componente visual preparado — sem lógica de catálogo"
        inertTargetId="mobile-preview-shell"
        returnFocusRef={filterBtnRef}
        onClose={() => setFilterOpen(false)}
        onClear={() => setFilterOpen(false)}
        onApply={() => setFilterOpen(false)}
      >
        <p className="rounded-md border border-dashed border-[var(--border)] bg-[var(--card)] p-4 text-sm text-[var(--muted-foreground)]">
          Slot genérico `children` reservado para futura composição do catálogo sem acoplamento ao shell.
        </p>
      </MobileFilterSheet>
    </>
  );
}
