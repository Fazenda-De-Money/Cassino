"use client";

import {
  ArrowLeft,
  Bell,
  Clock,
  HeartHandshake,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Shield,
  Sliders,
  UserCircle,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { PageTransition } from "@/components/ui/PageTransition";
import { cn } from "@/lib/cn";

export type AccountSectionKey =
  | "overview"
  | "profile"
  | "security"
  | "history"
  | "preferences"
  | "privacy"
  | "responsible-use"
  | "notifications"
  | "support";

const ACCOUNT_NAV_ITEMS: ReadonlyArray<{
  key: AccountSectionKey;
  href: string;
  label: string;
  Icon: typeof UserCircle;
}> = [
  { key: "overview", href: "/account", label: "Visão geral", Icon: LayoutDashboard },
  { key: "profile", href: "/account/profile", label: "Meu perfil e dados", Icon: UserCircle },
  { key: "security", href: "/account/security", label: "Segurança", Icon: Shield },
  { key: "history", href: "/account/history", label: "Histórico", Icon: Clock },
  { key: "preferences", href: "/account/preferences", label: "Preferências", Icon: Sliders },
  { key: "privacy", href: "/account/privacy", label: "Privacidade", Icon: Lock },
  { key: "responsible-use", href: "/account/responsible-use", label: "Uso responsável", Icon: HeartHandshake },
  { key: "notifications", href: "/account/notifications", label: "Notificações", Icon: Bell },
  { key: "support", href: "/account/support", label: "Central de ajuda", Icon: HelpCircle },
];

export function AccountLayoutShell({
  activeSection,
  title,
  subtitle,
  children,
}: {
  activeSection: AccountSectionKey;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <PlayerShell title={title} subtitle={subtitle} showFooter>
      <div className="grid gap-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start">
        <aside
          aria-label="Navegação da conta"
          className="hidden rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 lg:sticky lg:top-6 lg:block"
        >
          <nav aria-label="Menu da Central da Conta">
            <ul className="space-y-1">
              {ACCOUNT_NAV_ITEMS.map(({ key, href, label, Icon }) => {
                const active = activeSection === key;
                return (
                  <li key={key}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors duration-[var(--motion-instant,120ms)]",
                        active
                          ? "bg-[var(--primary)] font-bold text-[var(--primary-foreground)]"
                          : "text-[var(--muted-foreground)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]",
                      )}
                    >
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0 space-y-4">
          <nav
            aria-label="Seções da conta"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [overscroll-behavior-x:contain] [touch-action:pan-x] lg:hidden"
          >
            {ACCOUNT_NAV_ITEMS.map(({ key, href, label, Icon }) => {
              const active = activeSection === key;
              return (
                <Link
                  key={key}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                </Link>
              );
            })}
          </nav>

          {activeSection !== "overview" ? (
            <div className="lg:hidden">
              <Link
                href="/account"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                <span>Voltar para Minha Conta</span>
              </Link>
            </div>
          ) : null}

          <PageTransition>{children}</PageTransition>
        </div>
      </div>
    </PlayerShell>
  );
}
