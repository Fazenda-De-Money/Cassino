"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  Compass,
  FlaskConical,
  HelpCircle,
  History,
  LogOut,
  Menu,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  UserCheck,
  UserCircle,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { readCsrfToken } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

interface AuthMeActor {
  id: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
}

const NAV_GROUPS = [
  {
    heading: "Laboratório & Transparência",
    items: [
      { href: "/", label: "Visão Experimental", icon: Compass },
      { href: "/catalog", label: "Catálogo de Modelos", icon: BookOpen },
      { href: "/simulation", label: "Simulation Studio", icon: FlaskConical },
      { href: "/verification", label: "Verificações & Commit-Reveal", icon: UserCheck },
    ],
  },
  {
    heading: "Conta PAM & FCRED",
    items: [
      { href: "/wallet", label: "Carteira FCRED", icon: Wallet },
      { href: "/history", label: "Histórico e Extrato", icon: History },
      { href: "/profile", label: "Perfil da Conta", icon: UserCircle },
      { href: "/settings", label: "Privacidade e Limites", icon: SlidersHorizontal },
      { href: "/security", label: "Sessões e Segurança", icon: Shield },
      { href: "/help", label: "Ajuda e Portas Locais", icon: HelpCircle },
    ],
  },
];

async function fetchSessionActor(): Promise<AuthMeActor | null> {
  const res = await fetch("/api/auth/me", { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { actor?: AuthMeActor };
  return json.actor ?? null;
}

async function fetchServicesSummary(): Promise<{ onlineCount: number; total: number } | null> {
  const res = await fetch("/api/services/health", { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { services?: Array<{ status: string }> };
  if (!Array.isArray(json.services)) return null;
  const onlineCount = json.services.filter((s) => s.status === "ONLINE" || s.status === "DEGRADED").length;
  return { onlineCount, total: json.services.length };
}

export function PlayerShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const pushToast = useUiStore((s) => s.pushToast);

  const { data: actor } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchSessionActor,
    staleTime: 20_000,
  });

  const { data: svcSummary } = useQuery({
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
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-[var(--primary-foreground)]"
      >
        Pular para o conteúdo principal
      </a>

      <div
        role="note"
        className="border-b border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-center text-xs text-[var(--foreground)]"
      >
        Ambiente experimental CORE_ZERO · Exclusivo em loopback local · Créditos fictícios <strong>FCRED</strong> (sem dinheiro real, sem apostas monetárias)
      </div>

      <div className="mx-auto flex max-w-7xl">
        <aside
          aria-label="Navegação principal"
          className={cn(
            "fixed inset-y-0 left-0 z-40 w-72 border-r border-[var(--border)] bg-[var(--card)] p-4 transition-transform duration-200 ease-out lg:static lg:block lg:translate-x-0",
            mobileNavOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="mb-6 flex items-center justify-between gap-2">
            <Link href="/" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-2.5 text-base font-semibold text-[var(--foreground)]">
              <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary)] text-xs font-semibold text-[var(--primary-foreground)]">
                C0
              </span>
              <span>CORE_ZERO Player</span>
            </Link>
            <Button
              variant="ghost"
              aria-label="Fechar menu lateral"
              onClick={() => setMobileNavOpen(false)}
              className="min-w-11 px-3 lg:hidden"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>

          <nav className="space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  {group.heading}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-150",
                        active
                          ? "bg-[var(--primary)]/15 text-[var(--foreground)] underline decoration-[var(--primary)] decoration-2 underline-offset-4"
                          : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
                      )}
                    >
                      <Icon aria-hidden="true" className={cn("h-4 w-4 shrink-0", active ? "text-[var(--primary)]" : "")} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--muted)]/50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--foreground)]">Serviços Locais</span>
              <Activity aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
            </div>
            <p className="mt-1 text-[var(--muted-foreground)]">
              {svcSummary ? `${svcSummary.onlineCount}/${svcSummary.total} respondendo` : "Aguardando verificação"}
            </p>
            <Link href="/help#servicos" className="mt-2 inline-block font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
              Ver painel de portas
            </Link>
          </div>
        </aside>

        {mobileNavOpen ? (
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 z-30 bg-black/55 lg:hidden"
          />
        ) : null}

        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)]/70 px-4 py-3 md:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                aria-label="Abrir menu de navegação"
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen(true)}
                className="min-w-11 px-3 lg:hidden"
              >
                <Menu aria-hidden="true" className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-xl font-semibold text-[var(--foreground)] md:text-2xl">{title}</h1>
                {subtitle ? <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">{subtitle}</p> : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                onClick={toggleTheme}
              >
                {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
                <span className="hidden sm:inline">{theme === "dark" ? "Tema claro" : "Tema escuro"}</span>
              </Button>

              {actor ? (
                <div className="flex items-center gap-2">
                  <ConnectivityBadge status="ONLINE" label={actor.displayName} />
                  <Button variant="ghost" onClick={handleLogout} aria-label="Encerrar sessão">
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    <span className="hidden sm:inline">Sair</span>
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--card)]"
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:opacity-90"
                  >
                    Cadastro
                  </Link>
                </div>
              )}
            </div>
          </header>

          <main id="main-content" tabIndex={-1} className="px-4 py-6 md:px-6 lg:px-8">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>
        </div>
      </div>
    </div>
  );
}
