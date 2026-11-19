"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type {
  MobileDrawerProps,
  MobileHeaderProps,
  MobileSafeAreaProps,
  ShellServicesSummary,
  ShellSessionActor,
} from "@/components/layout/shell-contracts";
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

export interface PlayerShellComponentProps {
  title: string;
  subtitle?: string;
  showInformativeBanner?: boolean;
  heroSlot?: ReactNode;
  showFooter?: boolean;
  renderMobileHeader?: (props: MobileHeaderProps) => ReactNode;
  renderMobileDrawer?: (props: MobileDrawerProps) => ReactNode;
  renderSafeAreaWrapper?: (props: MobileSafeAreaProps) => ReactNode;
  children: ReactNode;
}

/** Fachada retrocompatível de shell para páginas do Player Frontend. */
export function PlayerShell({
  title,
  subtitle,
  showInformativeBanner = false,
  heroSlot,
  showFooter = false,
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

  async function handleLogout() {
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
  }

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      showInformativeBanner={showInformativeBanner}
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
      renderMobileHeader={renderMobileHeader}
      renderMobileDrawer={renderMobileDrawer}
      renderSafeAreaWrapper={renderSafeAreaWrapper}
    >
      {children}
    </AppShell>
  );
}
