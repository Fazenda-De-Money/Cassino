"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { useSessionActor } from "@/components/layout/canonical/session";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr, formatFcredMinor, formatMinorUnitsLabel } from "@/lib/format/fcred";

interface WalletPayload {
  currency: "FCRED";
  actorId: string;
  status: "CONNECTED" | "DEGRADED" | "UNAVAILABLE" | "DISCONNECTED" | "MISCONFIGURED";
  walletProvisioned: boolean;
  wallet: {
    id: string;
    account_id: string;
    owner_id: string;
    currency: string;
    available_balance: number;
    reserved_balance: number;
    posted_balance: number;
    status: string;
    updated_at: string;
  } | null;
  detail: string;
  errorCode: string | null;
  checkedAt: string;
}

export default function WalletPage() {
  const actor = useSessionActor();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["wallet", actor?.id ?? null],
    queryFn: () => playerFetch<WalletPayload>("/api/wallet"),
    retry: false,
  });

  const isAuthError = error instanceof ApiClientError && (error.status === 401 || error.status === 403);

  return (
    <PlayerShell
      title="Créditos FCRED (Homologação)"
      subtitle="Saldo demonstrativo em ambiente de homologação, sem valor monetário real."
      showFooter
    >
      <div className="space-y-6">
        <AlertBanner
          kind="info"
          title="Créditos virtuais FCRED sem dinheiro real"
          detail="Não existem depósitos, saques ou pagamentos neste ambiente. Os valores FCRED servem exclusivamente para demonstrações."
        />

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        ) : isAuthError ? (
          <EmptyState
            title="Entre na sua conta para consultar o saldo FCRED"
            description={(error as ApiClientError).message}
            action={
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
              >
                Entrar na conta
              </Link>
            }
          />
        ) : error ? (
          <AlertBanner
            kind="error"
            title="Falha ao consultar saldo"
            detail={error instanceof Error ? error.message : "Não foi possível consultar seu saldo no momento."}
          />
        ) : data ? (
          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Resumo de Créditos Demonstrativos"
                subtitle={data.detail}
              />

              {data.wallet && data.status === "CONNECTED" ? (
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-4">
                    <p className="text-xs text-[var(--muted-foreground)]">Saldo Disponível</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                      {formatFcredMinor(data.wallet.available_balance)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                      {formatMinorUnitsLabel(data.wallet.available_balance)}
                    </p>
                  </div>

                  <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-4">
                    <p className="text-xs text-[var(--muted-foreground)]">Créditos Reservados</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                      {formatFcredMinor(data.wallet.reserved_balance)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                      {formatMinorUnitsLabel(data.wallet.reserved_balance)}
                    </p>
                  </div>

                  <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-4">
                    <p className="text-xs text-[var(--muted-foreground)]">Saldo Contabilizado</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                      {formatFcredMinor(data.wallet.posted_balance)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                      Atualizado em {formatDateTimePtBr(data.wallet.updated_at)}
                    </p>
                  </div>
                </div>
              ) : data.status === "CONNECTED" && !data.walletProvisioned ? (
                <AlertBanner
                  kind="warning"
                  title="Saldo FCRED ainda não provisionado"
                  detail="Esta conta ainda não possui saldo demonstrativo provisionado neste ambiente."
                />
              ) : (
                <AlertBanner
                  kind="error"
                  title="Consulta temporariamente indisponível"
                  detail="Não foi possível confirmar seu saldo FCRED no momento."
                />
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]">
                <span>
                  Atualizado em {formatDateTimePtBr(data.checkedAt)}
                </span>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background)]"
                  >
                    Atualizar saldo
                  </button>
                  <Link
                    href="/account/history"
                    className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 py-2 text-sm font-bold text-[var(--primary-foreground)]"
                  >
                    Ver histórico FCRED
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        ) : null}
      </div>
    </PlayerShell>
  );
}
