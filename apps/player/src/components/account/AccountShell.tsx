"use client";

import { useQuery } from "@tanstack/react-query";
import { Shield, Sliders, UserCircle, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import type { ShellSessionActor } from "@/components/layout/shell-contracts";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

export type AccountTabKey = "profile" | "settings" | "security";

const ACCOUNT_TABS: ReadonlyArray<{
  key: AccountTabKey;
  href: "/profile" | "/settings" | "/security";
  label: string;
  Icon: typeof UserCircle;
}> = [
  { key: "profile", href: "/profile", label: "Perfil", Icon: UserCircle },
  { key: "settings", href: "/settings", label: "Preferências e Limites", Icon: Sliders },
  { key: "security", href: "/security", label: "Segurança e Sessões", Icon: Shield },
];

/** Cabeçalho e subnavegação horizontal da área Minha Conta (sem sidebar e restrita ao próprio usuário). */
export function AccountShell({
  activeTab,
  title,
  subtitle,
  children,
}: {
  activeTab: AccountTabKey;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const avatarStyle = useUiStore((s) => s.avatarStyle);
  const { data: actor = null } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return null;
      const json = (await res.json()) as { actor?: ShellSessionActor };
      return json.actor ?? null;
    },
    staleTime: 20_000,
  });

  return (
    <PlayerShell title={title} subtitle={subtitle} showFooter>
      <div className="space-y-6">
        <section
          aria-label="Resumo e abas da conta"
          className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--elev-1)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3.5">
              <Avatar name={actor?.displayName ?? "Visitante"} size="lg" variant={avatarStyle} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-[var(--foreground)]">
                    {actor ? actor.displayName : "Sessão não autenticada"}
                  </h2>
                  {actor ? <Badge tone="primary">{actor.role}</Badge> : null}
                  {actor ? (
                    <Badge tone={actor.status === "ACTIVE" ? "success" : "danger"}>{actor.status}</Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                  {actor
                    ? `${actor.email} · Somente dados do próprio titular`
                    : "Entre na sua conta para gerenciar perfil, preferências e sessões ativas."}
                </p>
              </div>
            </div>

            <Link
              href="/wallet"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--popover)] px-4 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)]"
            >
              <Wallet aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Carteira FCRED</span>
            </Link>
          </div>

          <nav aria-label="Abas da conta" className="mt-4 flex flex-wrap gap-2">
            {ACCOUNT_TABS.map(({ key, href, label, Icon }) => {
              const active = activeTab === key;
              return (
                <Link
                  key={key}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors duration-150",
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "bg-[var(--surface)] text-[var(--muted-foreground)] hover:bg-[var(--popover)] hover:text-[var(--foreground)]",
                  )}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </section>

        {children}
      </div>
    </PlayerShell>
  );
}
