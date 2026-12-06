"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge, type ConnectivityKind } from "@/components/ui/ConnectivityBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr, formatFcredMinor, formatMinorUnitsLabel } from "@/lib/format/fcred";

interface WalletPayload {
  currency: "FCRED";
  actorId: string;
  status: "CONNECTED" | "DEGRADED" | "UNAVAILABLE" | "DISCONNECTED" | "MISCONFIGURED";
  dataOrigin: ConnectivityKind;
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
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["wallet"],
    queryFn: () => playerFetch<WalletPayload>("/api/wallet"),
    retry: false,
  });

  const isAuthError = error instanceof ApiClientError && (error.status === 401 || error.status === 403);
  const serviceUnavailable = Boolean(data && data.status !== "CONNECTED");

  return (
    <PlayerShell
      title="Carteira Experimental FCRED"
      subtitle="Saldo virtual FCRED consultado diretamente no ledger experimental."
    >
      <div className="space-y-6">
        <AlertBanner
          kind="info"
          title="Créditos virtuais FCRED sem valor financeiro"
          detail="Não existem depósitos nem saques reais neste ambiente. Saldo exibido exclusivamente a partir do ledger autoritativo de laboratório."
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
                Entrar no ambiente experimental
              </Link>
            }
          />
        ) : error ? (
          <AlertBanner
            kind="error"
            title="Falha ao consultar carteira"
            detail={error instanceof Error ? error.message : "Erro ao comunicar com o BFF."}
          />
        ) : data ? (
          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Status do Provisionamento e Conectividade"
                subtitle={data.detail}
                action={<ConnectivityBadge status={data.dataOrigin} />}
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
                  title="Carteira FCRED ainda não provisionada"
                  detail="O Financial Core respondeu normalmente, porém esta conta sintética ainda não possui carteira FCRED provisionada."
                />
              ) : (
                <AlertBanner
                  kind="error"
                  title={`Serviço financeiro ${serviceUnavailable ? data.status : "UNAVAILABLE"}`}
                  detail="Não foi possível confirmar o saldo FCRED. Nenhum valor zerado sintético é fabricado durante indisponibilidade."
                />
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]">
                <span>
                  Verificado em {formatDateTimePtBr(data.checkedAt)} · Origem: {data.dataOrigin}
                </span>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background)]"
                  >
                    Atualizar saldo
                  </button>
                  <Link
                    href="/history"
                    className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
                  >
                    Ver extrato paginado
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
