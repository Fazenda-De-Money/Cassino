"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, type ReactNode } from "react";
import { FirstLoginBirthYearModal } from "@/components/account/FirstLoginBirthYearModal";
import { AppShell } from "@/components/layout/AppShell";
import {
  MobileDrawer,
  MobileHeader,
  MobileSafeArea,
  type MobileNavGroup,
} from "@/components/layout/mobile";
import type {
  MobileDrawerProps,
  MobileHeaderProps,
  MobileSafeAreaProps,
  ShellServicesSummary,
  ShellSessionActor,
} from "@/components/layout/shell-contracts";
import { Button } from "@/components/ui/Button";
import { readCsrfToken } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

async function fetchSessionActor(): Promise<ShellSessionActor | null> {
  const res = await fetch("/api/auth/me", { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { actor?: ShellSessionActor };
  return json.actor ?? null;
}

async function fetchServicesSummary(): Promise<ShellServicesSummary | null> {
  const res = await fetch("/api/services/health", { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { services?: Array<{ status: string }> };
  if (!Array.isArray(json.services)) return null;
  const onlineCount = json.services.filter(
    (s) => s.status === "ONLINE" || s.status === "DEGRADED",
  ).length;
  return { onlineCount, total: json.services.length };
}

function renderDefaultMobileHeader(p: MobileHeaderProps): ReactNode {
  return (
    <div className="lg:hidden">
      <div
        role="note"
        className="cz-pt-safe-compact cz-px-safe border-b border-[var(--border)] bg-[var(--regulatory-bar-bg)] pb-1 text-center text-[11px] font-semibold text-[var(--regulatory-bar-fg)]"
      >
        Homologação Esmeralda Bet · Créditos <strong>FCRED</strong> · Sem dinheiro real
      </div>
      <MobileHeader
        brandHref="/"
        drawerOpen={p.mobileNavOpen}
        drawerId={p.drawerId}
        onToggleDrawer={p.onOpenDrawer}
        hamburgerRef={p.triggerRef}
        actions={
          <>
            <Button
              variant="secondary"
              aria-label={p.theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              onClick={p.onToggleTheme}
              className="cz-touch-control min-h-12 min-w-12 px-0"
            >
              {p.theme === "dark" ? (
                <Sun aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4" />
              )}
            </Button>
            {p.actor ? (
              <Button variant="ghost" onClick={p.onLogout} aria-label="Encerrar sessão" className="cz-touch-control min-h-12 min-w-12 px-0">
                <LogOut aria-hidden="true" className="h-4 w-4" />
              </Button>
            ) : (
              <Link
                href="/login"
                className="cz-touch-control inline-flex min-h-12 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-3.5 text-xs font-semibold text-[var(--foreground)]"
              >
                Entrar
              </Link>
            )}
          </>
        }
      />
    </div>
  );
}

function renderDefaultSafeAreaWrapper(p: MobileSafeAreaProps): ReactNode {
  return (
    <MobileSafeArea horizontal={false} fullViewport={p.minFullDynamicViewport ?? false} className={p.className}>
      {p.children}
    </MobileSafeArea>
  );
}

export interface PlayerShellComponentProps {
  title: string;
  subtitle?: string;
  showInformativeBanner?: boolean;
  hidePageHeader?: boolean;
  compactMainPadding?: boolean;
  heroSlot?: ReactNode;
  showFooter?: boolean;
  renderMobileHeader?: (props: MobileHeaderProps) => ReactNode;
  renderMobileDrawer?: (props: MobileDrawerProps) => ReactNode;
  renderSafeAreaWrapper?: (props: MobileSafeAreaProps) => ReactNode;
  children: ReactNode;
}

/** Fachada unificada desktop, tablet e mobile do Player Frontend CORE_ZERO. */
export function PlayerShell({
  title,
  subtitle,
  showInformativeBanner = false,
  hidePageHeader = false,
  compactMainPadding = false,
  heroSlot,
  showFooter = true,
  renderMobileHeader,
  renderMobileDrawer,
  renderSafeAreaWrapper,
  children,
}: PlayerShellComponentProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const pushToast = useUiStore((s) => s.pushToast);

  const { data: actor = null } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchSessionActor,
    staleTime: 20_000,
  });

  const { data: svcSummary = null } = useQuery({
    queryKey: ["services", "summary"],
    queryFn: fetchServicesSummary,
    staleTime: 25_000,
  });

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": readCsrfToken() },
      });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "info", title: "Sessão encerrada" });
      router.push("/login");
    }
  }, [pushToast, queryClient, router]);

  const defaultRenderMobileDrawer = useCallback(
    (p: MobileDrawerProps) => {
      const mappedGroups: MobileNavGroup[] = p.groups.map((g) => ({
        id: g.id,
        heading: g.heading,
        items: g.items.map((item) => ({
          id: item.id,
          href: item.href,
          label: item.label,
          shortLabel: item.shortLabel,
        })),
      }));

      const authSlot = actor ? (
        <>
          <Link
            href="/profile"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)]"
          >
            {actor.displayName}
          </Link>
          <Button variant="secondary" onClick={handleLogout} className="min-h-11 text-xs font-bold">
            Sair
          </Button>
        </>
      ) : (
        <>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)]"
          >
            Entrar
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--primary)] px-3 text-xs font-bold text-[var(--primary-foreground)]"
          >
            Criar Conta
          </Link>
        </>
      );

      const footerSlot = (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
          <p className="font-semibold text-[var(--foreground)]">Esmeralda Bet</p>
          <p className="mt-1 text-[var(--muted-foreground)]">
            Homologação FCRED · Sem dinheiro real
          </p>
          <Link
            href="/account/support"
            className="mt-2 inline-flex font-semibold text-[var(--primary)] hover:underline"
          >
            Central de ajuda
          </Link>
        </div>
      );

      return (
        <MobileDrawer
          id={p.id}
          open={p.open}
          groups={mappedGroups}
          currentPath={p.pathname}
          inertTargetId={p.appShellElementId}
          returnFocusRef={p.returnFocusRef}
          onClose={p.onClose}
          authSlot={authSlot}
          footerSlot={footerSlot}
        />
      );
    },
    [actor, handleLogout],
  );

  return (
    <>
      <AppShell
        title={title}
        subtitle={subtitle}
        showInformativeBanner={showInformativeBanner}
        hidePageHeader={hidePageHeader}
        compactMainPadding={compactMainPadding}
        heroSlot={heroSlot}
        showFooter={showFooter}
        pathname={pathname}
        actor={actor}
        servicesSummary={svcSummary}
        theme={theme}
        mobileNavOpen={mobileNavOpen}
        onSetMobileNavOpen={setMobileNavOpen}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
        renderMobileHeader={renderMobileHeader ?? renderDefaultMobileHeader}
        renderMobileDrawer={renderMobileDrawer ?? defaultRenderMobileDrawer}
        renderSafeAreaWrapper={renderSafeAreaWrapper ?? renderDefaultSafeAreaWrapper}
      >
        {children}
      </AppShell>
      <FirstLoginBirthYearModal
        open={Boolean(actor && actor.role === "PLAYER" && actor.requiresBirthYear)}
        onLogout={handleLogout}
      />
    </>
  );
}
