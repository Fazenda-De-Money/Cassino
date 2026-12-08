"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  Clock,
  HeartHandshake,
  HelpCircle,
  Lock,
  Shield,
  Sliders,
  UserCircle,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface AuthMeResponse {
  authenticated: boolean;
  actor: {
    id: string;
    displayName: string;
    email: string;
    mfaEnabled?: boolean;
  } | null;
}

const ACCOUNT_DIRECTORY = [
  {
    href: "/account/profile",
    title: "Meu perfil e dados pessoais",
    desc: "Nome de exibição, idioma, fuso horário e avatar.",
    Icon: UserCircle,
  },
  {
    href: "/account/security",
    title: "Segurança da conta",
    desc: "Alteração de senha, MFA TOTP e sessões ativas.",
    Icon: Shield,
  },
  {
    href: "/account/preferences",
    title: "Preferências de experiência",
    desc: "Áudio, música, qualidade gráfica e movimento reduzido.",
    Icon: Sliders,
  },
  {
    href: "/account/history",
    title: "Histórico e registros",
    desc: "Atividades recentes, acessos, alterações e extrato FCRED.",
    Icon: Clock,
  },
  {
    href: "/account/privacy",
    title: "Privacidade e dados",
    desc: "Consentimentos, comunicações e transparência cadastral.",
    Icon: Lock,
  },
  {
    href: "/account/responsible-use",
    title: "Uso responsável",
    desc: "Limites de tempo, pausa voluntária e encerramento.",
    Icon: HeartHandshake,
  },
  {
    href: "/account/notifications",
    title: "Central de notificações",
    desc: "Avisos reais de segurança, conta e suporte.",
    Icon: Bell,
  },
  {
    href: "/account/support",
    title: "Central de ajuda",
    desc: "Perguntas frequentes sobre acesso, segurança e FCRED.",
    Icon: HelpCircle,
  },
] as const;

export function AccountOverviewView() {
  const avatarStyle = useUiStore((s) => s.avatarStyle);
  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => playerFetch<AuthMeResponse>("/api/auth/me"),
    retry: false,
  });

  const actor = meQuery.data?.actor ?? null;
  const isUnauth =
    !actor ||
    (meQuery.error instanceof ApiClientError &&
      (meQuery.error.status === 401 || meQuery.error.status === 403));

  return (
    <div className="space-y-5">
      <Card>
        {actor ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <Avatar name={actor.displayName} size="lg" variant={avatarStyle} />
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-[var(--foreground)]">
                  {actor.displayName}
                </h2>
                <p className="truncate text-sm text-[var(--muted-foreground)]">{actor.email}</p>
                <p className="mt-1 text-xs font-medium text-[var(--primary)]">
                  {actor.mfaEnabled ? "Verificação em duas etapas ativa" : "MFA disponível para ativação"}
                </p>
              </div>
            </div>

            <Link
              href="/wallet"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-gold)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--accent-gold)] hover:border-[var(--primary)]"
            >
              <Wallet aria-hidden="true" className="h-4 w-4" />
              <span>Saldo demonstrativo FCRED</span>
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--foreground)]">
                Central da Conta Esmeralda Bet
              </h2>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                {isUnauth
                  ? "Entre na sua conta para gerenciar dados pessoais, segurança e preferências."
                  : "Carregando informações da conta..."}
              </p>
            </div>
            <Link
              href="/login?next=/account"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[#07190f]"
            >
              Entrar
            </Link>
          </div>
        )}
      </Card>

      <AlertBanner
        kind="info"
        title="Ambiente de homologação sem dinheiro real"
        detail="Seus registros exibem créditos virtuais FCRED exclusivamente para demonstração, sem depósitos ou saques."
      />

      <section aria-label="Configurações e serviços da conta" className="grid gap-3 sm:grid-cols-2">
        {ACCOUNT_DIRECTORY.map(({ href, title, desc, Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 transition-colors duration-[var(--motion-instant,120ms)] hover:border-[var(--primary)]"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--primary)]">
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-[var(--foreground)]">{title}</p>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{desc}</p>
              </div>
            </div>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
          </Link>
        ))}
      </section>
    </div>
  );
}
