"use client";

import { Activity, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { DesktopNavigation } from "@/components/layout/DesktopNavigation";
import { EmeraldFooter } from "@/components/layout/EmeraldFooter";
import { MobileBottomNav, shouldHideMobileBottomNav } from "@/components/layout/mobile/MobileBottomNav";
import { InformativeBanner } from "@/components/layout/InformativeBanner";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import {
  SHELL_BREAKPOINTS_PX,
  type AppShellProps,
  type MobileDrawerProps,
  type MobileHeaderProps,
} from "@/components/layout/shell-contracts";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { DESKTOP_PRIMARY_NAV_ITEMS, SHELL_NAV_GROUPS } from "@/config/navigation";
import { cn } from "@/lib/cn";

const APP_SHELL_ELEMENT_ID = "cz-app-shell";
const MOBILE_DRAWER_ID = "cz-mobile-nav-drawer";

function FallbackMobileHeader({
  actor,
  theme,
  mobileNavOpen,
  drawerId,
  triggerRef,
  onOpenDrawer,
  onToggleTheme,
  onLogout,
}: MobileHeaderProps) {
  return (
    <header data-shell-header="mobile-fallback" className="sticky top-0 z-[var(--z-header)] bg-[var(--card)] lg:hidden">
      <div
        role="note"
        className="border-b border-[var(--border)] bg-[var(--regulatory-bar-bg)] px-4 py-1.5 text-center text-xs text-[var(--regulatory-bar-fg)]"
      >
        Homologação Esmeralda Bet · Créditos FCRED{" "}
        <strong>FCRED</strong> (sem dinheiro real)
      </div>
      <div className="flex min-h-14 items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2 md:px-6">
        <div className="flex items-center gap-2">
          <Button
            ref={triggerRef}
            variant="secondary"
            aria-label="Abrir menu de navegação"
            aria-controls={drawerId}
            aria-expanded={mobileNavOpen}
            onClick={onOpenDrawer}
            className="min-w-11 px-3"
          >
            <Menu aria-hidden="true" className="h-4 w-4" />
          </Button>
          <Link href="/" aria-label="Esmeralda Bet início" className="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--foreground)]">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary)] font-mono text-xs font-semibold text-[var(--primary-foreground)]"
            >
              ◆
            </span>
            <span className="hidden text-sm sm:inline">Esmeralda Bet</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
          </Button>
          {actor ? (
            <Button variant="ghost" onClick={onLogout} aria-label="Encerrar sessão">
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </Button>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-3 text-sm font-semibold text-[var(--foreground)]"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function FallbackMobileDrawer({
  id,
  open,
  groups,
  pathname,
  servicesSummary,
  returnFocusRef,
  onClose,
}: MobileDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const handleClose = useCallback(() => {
    onClose();
    queueMicrotask(() => returnFocusRef.current?.focus());
  }, [onClose, returnFocusRef]);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    const onResize = () => {
      if (window.innerWidth >= SHELL_BREAKPOINTS_PX.desktopCompactMin) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open, onClose, handleClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[var(--z-drawer-panel)] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu de navegação" id={id}>
      <div aria-hidden="true" onClick={handleClose} className="fixed inset-0 z-[var(--z-drawer-backdrop)] bg-black/60" />
      <div className="relative z-[var(--z-drawer-panel)] flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--foreground)]">Esmeralda Bet</span>
          <Button ref={closeBtnRef} variant="ghost" aria-label="Fechar menu lateral" onClick={handleClose} className="min-w-11 px-3">
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
        <nav aria-label="Navegação secundária" className="space-y-4">
          {groups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">{group.heading}</p>
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/" &&
                    item.href !== "/simulation" &&
                    pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-semibold",
                      active ? "bg-[var(--muted)] text-[var(--foreground)] underline decoration-[var(--primary)] decoration-2 underline-offset-4" : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
          <div className="flex items-center justify-between gap-2 font-semibold text-[var(--foreground)]">
            <span>Central de ajuda</span>
            <Activity aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
          </div>
          <p className="mt-1 text-[var(--muted-foreground)]">
            {servicesSummary ? `${servicesSummary.onlineCount}/${servicesSummary.total} respondendo` : "Aguardando verificação"}
          </p>
        </div>
      </div>
    </div>
  );
}

function MobileHeaderSlot({
  render,
  ...props
}: MobileHeaderProps & { render?: (p: MobileHeaderProps) => React.ReactNode }) {
  return render ? <>{render(props)}</> : <FallbackMobileHeader {...props} />;
}

function MobileDrawerSlot({
  render,
  ...props
}: MobileDrawerProps & { render?: (p: MobileDrawerProps) => React.ReactNode }) {
  return render ? <>{render(props)}</> : <FallbackMobileDrawer {...props} />;
}

/** Shell compartilhado sem sidebar fixa, sem rail lateral e sem MobileBottomNav global. */
export function AppShell({
  title,
  subtitle,
  showInformativeBanner = false,
  hidePageHeader = false,
  compactMainPadding = false,
  heroSlot,
  showFooter = false,
  pathname,
  actor,
  servicesSummary,
  theme,
  mobileNavOpen,
  onSetMobileNavOpen,
  onToggleTheme,
  onLogout,
  renderMobileHeader,
  renderMobileDrawer,
  renderSafeAreaWrapper,
  children,
}: AppShellProps) {
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  const shellContent = (
    <div className="min-h-[100dvh] bg-[var(--background)] text-[var(--foreground)]">
      <div id={APP_SHELL_ELEMENT_ID}>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[var(--z-modal)] focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-[var(--primary-foreground)]"
        >
          Pular para o conteúdo principal
        </a>

        <DesktopHeader actor={actor} servicesSummary={servicesSummary} theme={theme} onToggleTheme={onToggleTheme} onLogout={onLogout} />
        <DesktopNavigation items={DESKTOP_PRIMARY_NAV_ITEMS} pathname={pathname} />
        <MobileHeaderSlot
          render={renderMobileHeader}
          actor={actor}
          servicesSummary={servicesSummary}
          theme={theme}
          mobileNavOpen={mobileNavOpen}
          drawerId={MOBILE_DRAWER_ID}
          triggerRef={mobileTriggerRef}
          compactBrandBelowPx={420}
          onOpenDrawer={() => onSetMobileNavOpen(true)}
          onToggleTheme={onToggleTheme}
          onLogout={onLogout}
        />

        {heroSlot ? (
          <main id="main-content" tabIndex={-1}>
            {heroSlot}
            <ResponsiveContainer className="pb-8 pt-2.5 sm:pb-11 sm:pt-5">
              <ErrorBoundary>{children}</ErrorBoundary>
            </ResponsiveContainer>
          </main>
        ) : (
          <ResponsiveContainer
            as="main"
            id="main-content"
            tabIndex={-1}
            className={compactMainPadding ? "py-2 sm:py-4" : "py-5 min-[1180px]:py-6"}
          >
            {!hidePageHeader ? (
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold text-[var(--foreground)] md:text-2xl">{title}</h1>
                  {subtitle ? <p className="mt-1 text-sm text-[var(--muted-foreground)]">{subtitle}</p> : null}
                </div>
                {actor ? (
                  <div className="lg:hidden">
                    <ConnectivityBadge status="ONLINE" label={actor.displayName} />
                  </div>
                ) : null}
              </div>
            ) : null}
            {showInformativeBanner ? <InformativeBanner className="mb-5" /> : null}
            <ErrorBoundary>{children}</ErrorBoundary>
          </ResponsiveContainer>
        )}

        {showFooter ? <EmeraldFooter /> : null}
        {!shouldHideMobileBottomNav(pathname) ? <div className="h-16 md:hidden" aria-hidden="true" /> : null}
      </div>
      <MobileBottomNav pathname={pathname} />
      <MobileDrawerSlot
        render={renderMobileDrawer}
        id={MOBILE_DRAWER_ID}
        open={mobileNavOpen}
        groups={SHELL_NAV_GROUPS}
        pathname={pathname}
        servicesSummary={servicesSummary}
        appShellElementId={APP_SHELL_ELEMENT_ID}
        returnFocusRef={mobileTriggerRef}
        onClose={() => onSetMobileNavOpen(false)}
      />
    </div>
  );

  return renderSafeAreaWrapper ? renderSafeAreaWrapper({ children: shellContent }) : shellContent;
}
