"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge, type ConnectivityKind } from "@/components/ui/ConnectivityBadge";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr, formatFcredMinor } from "@/lib/format/fcred";

interface LedgerItem {
  id: number;
  entry_uid: string;
  transaction_id: string;
  transaction_type: string;
  reference_id: string;
  description: string;
  direction: "DEBIT" | "CREDIT";
  amount: number;
  currency: string;
  balance_after: number;
  created_at: string;
}

interface RoundItem {
  id: string;
  game_code: string;
  status: string;
  wager_credits: number;
  payout_credits: number;
  created_at: string;
}

interface HistoryPayload {
  currency: "FCRED";
  ledger: {
    status: string;
    dataOrigin: ConnectivityKind;
    walletId: string | null;
    walletProvisioned?: boolean;
    items: LedgerItem[];
    nextCursor: number | null;
    hasMore: boolean;
    detail: string;
  };
  roundsStatus: "AVAILABLE" | "UNAVAILABLE";
  rounds: RoundItem[];
}

export default function HistoryPage() {
  const [tab, setTab] = useState<"ledger" | "rounds">("ledger");
  const [cursorStack, setCursorStack] = useState<number[]>([]);
  const currentCursor = cursorStack[cursorStack.length - 1];

  const { data, isLoading, error } = useQuery({
    queryKey: ["history", currentCursor ?? 0],
    queryFn: () =>
      playerFetch<HistoryPayload>(currentCursor ? `/api/history?cursor=${currentCursor}&limit=10` : "/api/history?limit=10"),
    retry: false,
  });

  const isAuthError = error instanceof ApiClientError && (error.status === 401 || error.status === 403);

  return (
    <PlayerShell
      title="Histórico e Extrato FCRED"
      subtitle="Lançamentos financeiros paginados por cursor no Financial Core e rodadas registradas no PAM."
    >
      <div className="space-y-6">
        <div role="tablist" aria-label="Tipo de histórico" className="flex flex-wrap gap-2">
          <Button
            role="tab"
            aria-selected={tab === "ledger"}
            variant={tab === "ledger" ? "primary" : "secondary"}
            onClick={() => setTab("ledger")}
          >
            Extrato FCRED (Ledger)
          </Button>
          <Button
            role="tab"
            aria-selected={tab === "rounds"}
            variant={tab === "rounds" ? "primary" : "secondary"}
            onClick={() => setTab("rounds")}
          >
            Histórico de Rodadas
          </Button>
        </div>

        {isAuthError ? (
          <EmptyState
            title="Autenticação necessária"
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
            title="Falha ao carregar histórico"
            detail={error instanceof Error ? error.message : "Erro ao consultar /api/history."}
          />
        ) : tab === "ledger" ? (
          <Card>
            <CardHeader
              title="Lançamentos no Financial Core (FCRED)"
              subtitle={data?.ledger.detail ?? "Consultando lançamentos paginados..."}
              action={data ? <ConnectivityBadge status={data.ledger.dataOrigin} /> : null}
            />

            {data && data.ledger.status !== "CONNECTED" ? (
              <AlertBanner
                kind="error"
                title={`Extrato ${data.ledger.status}`}
                detail="Serviço financeiro indisponível no momento; nenhum saldo ou lançamento foi preenchido localmente."
              />
            ) : (
              <>
                <DataTable
                  caption="Extrato paginado de lançamentos FCRED"
                  loading={isLoading}
                  rows={data?.ledger.items ?? []}
                  rowKey={(row) => row.entry_uid}
                  emptyTitle="Sem lançamentos FCRED neste período"
                  emptyDescription="Ainda não existem movimentos financeiros gravados para esta conta experimental."
                  columns={[
                    { key: "id", header: "Seq", render: (r) => <span className="font-mono text-xs tabular-nums">#{r.id}</span> },
                    { key: "type", header: "Tipo", render: (r) => <span className="font-semibold">{r.transaction_type}</span> },
                    {
                      key: "dir",
                      header: "Direção",
                      render: (r) => <Badge tone={r.direction === "CREDIT" ? "success" : "warning"}>{r.direction}</Badge>,
                    },
                    {
                      key: "amt",
                      header: "Valor (FCRED)",
                      align: "right",
                      render: (r) => <span className="font-mono tabular-nums">{formatFcredMinor(r.amount)}</span>,
                    },
                    {
                      key: "after",
                      header: "Saldo após",
                      align: "right",
                      render: (r) => <span className="font-mono tabular-nums">{formatFcredMinor(r.balance_after)}</span>,
                    },
                    {
                      key: "dt",
                      header: "Data",
                      render: (r) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(r.created_at)}</span>,
                    },
                  ]}
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="secondary"
                    disabled={cursorStack.length === 0}
                    onClick={() => setCursorStack((prev) => prev.slice(0, -1))}
                  >
                    Página anterior
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={!data?.ledger.hasMore || !data?.ledger.nextCursor}
                    onClick={() => {
                      const next = data?.ledger.nextCursor;
                      if (next) setCursorStack((prev) => [...prev, next]);
                    }}
                  >
                    Próxima página
                  </Button>
                </div>
              </>
            )}
          </Card>
        ) : (
          <Card>
            <CardHeader
              title="Rodadas Experimentais Registradas"
              subtitle="Histórico consolidado pela sessão do participante no PAM."
              action={<ConnectivityBadge status={data?.roundsStatus === "AVAILABLE" ? "LIVE_PAM" : "UNAVAILABLE"} />}
            />
            <DataTable
              caption="Histórico de rodadas do participante"
              loading={isLoading}
              rows={data?.rounds ?? []}
              rowKey={(r) => r.id}
              emptyTitle="Nenhuma rodada registrada"
              emptyDescription="Esta conta ainda não executou rodadas experimentais registradas no PAM."
              columns={[
                { key: "game", header: "Modelo", render: (r) => <span className="font-mono font-semibold">{r.game_code}</span> },
                { key: "status", header: "Estado", render: (r) => <Badge tone="neutral">{r.status}</Badge> },
                {
                  key: "wager",
                  header: "Alocado (FCRED)",
                  align: "right",
                  render: (r) => <span className="font-mono tabular-nums">{formatFcredMinor(r.wager_credits)}</span>,
                },
                {
                  key: "payout",
                  header: "Retorno (FCRED)",
                  align: "right",
                  render: (r) => <span className="font-mono tabular-nums">{formatFcredMinor(r.payout_credits)}</span>,
                },
                {
                  key: "created",
                  header: "Data",
                  render: (r) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(r.created_at)}</span>,
                },
              ]}
            />
          </Card>
        )}
      </div>
    </PlayerShell>
  );
}
