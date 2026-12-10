"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Coins,
  FileSearch,
  FileText,
  Gamepad2,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Badge, Button, Skeleton } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/client/api";
import { BRAND } from "@/config/brand";
import type { AuthenticatedActor, Permission } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
}

const BACKOFFICE_NAV: NavItem[] = [
  { href: "/backoffice", label: "Dashboard Operacional", icon: LayoutDashboard, permission: "admin:dashboard:read" },
  { href: "/backoffice/users", label: "Usuários & KYC", icon: Users, permission: "admin:users:read" },
  { href: "/backoffice/support", label: "Suporte & Chamados", icon: LifeBuoy, permission: "admin:users:read" },
  { href: "/backoffice/wallets", label: "Carteiras Virtuais", icon: Wallet, permission: "admin:wallets:read" },
  { href: "/backoffice/transactions", label: "Transações (Ledger)", icon: Coins, permission: "admin:transactions:read" },
  { href: "/backoffice/rounds", label: "Histórico de Rodadas", icon: Gamepad2, permission: "admin:rounds:read" },
  { href: "/backoffice/sessions", label: "Sessões Ativas", icon: Activity, permission: "admin:sessions:read" },
  { href: "/backoffice/security-alerts", label: "Alertas de Segurança", icon: ShieldAlert, permission: "admin:alerts:read" },
  { href: "/backoffice/reconciliation", label: "Reconciliação", icon: Scale, permission: "admin:reconciliation:read" },
  { href: "/backoffice/audit", label: "Trilhas de Auditoria", icon: FileSearch, permission: "admin:audit:read" },
  { href: "/backoffice/permissions", label: "Permissões & Aprovações", icon: KeyRound, permission: "admin:approvals:read" },
  { href: "/backoffice/rewards", label: "Rewards Engine", icon: Award, permission: "admin:rewards:read" },
  { href: "/backoffice/catalog", label: "Catálogo (Leitura)", icon: BookOpen, permission: "admin:settings:read" },
  { href: "/backoffice/content", label: "Conteúdo (Leitura)", icon: FileText, permission: "admin:settings:read" },
  { href: "/backoffice/reports", label: "Relatórios (Leitura)", icon: BarChart3, permission: "admin:dashboard:read" },
  { href: "/backoffice/settings", label: "Configurações Lab", icon: Settings, permission: "admin:settings:read" },
];

export function AppShell({
  mode = "backoffice",
  title,
  children,
}: {
  mode?: "backoffice";
  title: string;
  children: (actor: AuthenticatedActor) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [actor, setActor] = useState<AuthenticatedActor | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ actor: AuthenticatedActor }>("/api/v1/auth/me")
      .then((res) => {
        if (!active) return;
        if (res.actor.role === "PLAYER") {
          router.replace("/login?reason=session_expired");
          return;
        }
        if (!res.actor.mfaVerified) {
          router.replace("/login?reason=mfa_required");
          return;
        }
        setActor(res.actor);
      })
      .catch(() => {
        if (active) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, pathname, router]);

  async function handleLogout() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
    }
  }

  const navItems = BACKOFFICE_NAV.filter((i) => !i.permission || actor?.permissions.includes(i.permission));

  if (loading || !actor) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-[var(--primary-foreground)]"
      >
        Ir para o conteúdo principal
      </a>

      <div className="border-b bg-[var(--muted)] px-4 py-2 text-xs text-[var(--muted-foreground)] sm:px-6 lg:px-8">
        Esmeralda Bet · Administração · Console Administrativo Isolado · Homologação com Dados Sintéticos · Sem dinheiro real
      </div>

      <div className="flex min-h-[calc(100vh-33px)]">
        {/* Sidebar desktop */}
        <aside
          aria-label="Navegação principal"
          className={`${
            drawerOpen ? "fixed inset-y-0 left-0 z-40 flex" : "hidden"
          } w-72 shrink-0 flex-col border-r bg-[var(--card)] p-4 lg:static lg:flex`}
        >
          <div className="mb-4 flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2.5">
              <img src={BRAND.assets.symbol} alt="" width={28} height={28} className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-sm font-bold tracking-tight text-[var(--foreground)]">{BRAND.name}</p>
                <p className="text-xs text-[var(--muted-foreground)]">{BRAND.consoleSubtitle}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Fechar menu"
              onClick={() => setDrawerOpen(false)}
              className="min-h-11 min-w-11 rounded-md p-2 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "text-[var(--foreground)] hover:bg-[var(--muted)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 space-y-2 border-t pt-4">
            <div className="rounded-md bg-[var(--muted)] p-3 text-xs">
              <p className="font-semibold">{actor.displayName}</p>
              <p className="truncate font-mono text-[var(--muted-foreground)]">{actor.email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="info">{actor.role}</Badge>
                {actor.mfaVerified ? (
                  <Badge tone="success">
                    <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                    MFA VERIFICADO
                  </Badge>
                ) : (
                  <Badge tone="warning">MFA PENDENTE</Badge>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={toggleTheme}>
                {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                <span>{theme === "dark" ? "Tema Claro" : "Tema Escuro"}</span>
              </Button>
              <Button variant="ghost" onClick={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Encerrar sessão</span>
              </Button>
            </div>
          </div>
        </aside>

        {/* Conteúdo */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-4 border-b bg-[var(--card)] px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Abrir menu lateral"
                onClick={() => setDrawerOpen(true)}
                className="min-h-11 min-w-11 rounded-md border p-2 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-lg font-semibold tracking-tight sm:text-xl">{title}</h1>
            </div>
            <span className="hidden font-mono text-xs text-[var(--muted-foreground)] sm:inline">
              {actor.syntheticHandle}
            </span>
          </header>

          <main id="main-content" className="flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
            <ErrorBoundary scopeLabel={title}>{children(actor)}</ErrorBoundary>
          </main>
        </div>
      </div>
    </div>
  );
}
