"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, KpiCard, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface ReconReport {
  id: string;
  report_date: string;
  total_wallets: number;
  sum_wallet_balances: number;
  sum_ledger_net: number;
  total_rounds_wager: number;
  total_rounds_payout: number;
  discrepancy_credits: number;
  status: string;
  generated_at: string;
}

interface FcReconReport {
  id: string;
  status: string;
  wallets_checked: number;
  transactions_checked: number;
  reservations_checked: number;
  total_debits: number;
  total_credits: number;
  discrepancy_count: number;
  duration_ms: number;
  started_at: string;
}

interface ReconResponse {
  reports: ReconReport[];
  localDataOrigin?: DataSourceStatusKind;
  liveCheck: {
    liveWalletSum: number;
    liveLedgerSum: number;
    discrepancyCredits: number;
    balanced: boolean;
  };
  financialCore?: {
    status: DataSourceStatusKind;
    dataOrigin: DataSourceStatusKind;
    items: FcReconReport[];
    detail: string;
  };
}

function ReconciliationContent() {
  const [reports, setReports] = useState<ReconReport[]>([]);
  const [live, setLive] = useState<ReconResponse["liveCheck"] | null>(null);
  const [fc, setFc] = useState<ReconResponse["financialCore"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ReconResponse>("/api/v1/admin/reconciliation")
      .then((res) => {
        setReports(res.reports);
        setLive(res.liveCheck);
        setFc(res.financialCore ?? null);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Erro na reconciliação."))
      .finally(() => setLoading(false));
  }, []);

  if (error) return <AlertBanner kind="error" title="Erro" detail={error} />;

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Reconciliação do Financial Core (Ledger FCRED Real)"
        subtitle="Consultada diretamente de GET /v1/reconciliations quando o serviço local está ativo"
        action={fc ? <DataSourceBadge kind={fc.dataOrigin} /> : null}
      >
        {fc && fc.status !== "CONNECTED" && fc.status !== "DEGRADED" ? (
          <AlertBanner
            kind={fc.status === "DISCONNECTED" ? "warning" : "error"}
            title={`Financial Core ${fc.status}`}
            detail={fc.detail}
          />
        ) : (
          <DataTable
            caption="Relatórios reais de reconciliação do Financial Core"
            loading={loading}
            rows={fc?.items ?? []}
            emptyText="Nenhuma execução de reconciliação encontrada no Financial Core."
            rowKey={(r) => r.id}
            columns={[
              { key: "dt", header: "Início", render: (r) => <span className="font-mono text-xs">{r.started_at}</span> },
              { key: "w", header: "Carteiras", render: (r) => <span className="font-mono">{r.wallets_checked}</span> },
              { key: "tx", header: "Transações", render: (r) => <span className="font-mono">{r.transactions_checked}</span> },
              { key: "dc", header: "Divergências", render: (r) => <span className="font-mono">{r.discrepancy_count}</span> },
              {
                key: "st",
                header: "Status",
                render: (r) => <Badge tone={r.discrepancy_count === 0 ? "success" : "danger"}>{r.status}</Badge>,
              },
            ]}
          />
        )}
      </SectionPanel>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
        <span>Indicadores e histórico abaixo referem-se exclusivamente ao ledger PAM local:</span>
        <DataSourceBadge kind="SIMULATED_PAM_LOCAL" />
      </div>

      {live ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard label="Soma Carteiras PAM Local (VCR)" value={`${live.liveWalletSum} VCR`} />
          <KpiCard label="Soma Líquida Ledger PAM Local" value={`${live.liveLedgerSum} VCR`} />
          <KpiCard
            label="Discrepância PAM Local"
            value={`${live.discrepancyCredits} VCR`}
            hint={live.balanced ? "BALANCED — Base local íntegra" : "DISCREPANCY_FOUND"}
          />
        </div>
      ) : null}

      <SectionPanel title="Histórico de Relatórios de Reconciliação (PAM Local)" subtitle="Comparação automática da base local SQLite">
        <DataTable
          caption="Relatórios locais de reconciliação PAM"
          loading={loading}
          rows={reports}
          rowKey={(r) => r.id}
          columns={[
            { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.report_date}</span> },
            { key: "wal", header: "Carteiras (VCR)", render: (r) => <span className="font-mono">{r.sum_wallet_balances}</span> },
            { key: "led", header: "Ledger (VCR)", render: (r) => <span className="font-mono">{r.sum_ledger_net}</span> },
            { key: "disc", header: "Discrepância", render: (r) => <span className="font-mono">{r.discrepancy_credits}</span> },
            {
              key: "st",
              header: "Status",
              render: (r) => <Badge tone={r.status === "BALANCED" ? "success" : "danger"}>{r.status}</Badge>,
            },
          ]}
        />
      </SectionPanel>
    </div>
  );
}

export default function BackofficeReconciliationPage() {
  return <AppShell mode="backoffice" title="H. Relatórios de Reconciliação">{() => <ReconciliationContent />}</AppShell>;
}
