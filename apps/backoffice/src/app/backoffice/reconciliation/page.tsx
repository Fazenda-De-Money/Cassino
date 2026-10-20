"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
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

function ReconciliationContent() {
  const [reports, setReports] = useState<ReconReport[]>([]);
  const [live, setLive] = useState<{
    liveWalletSum: number;
    liveLedgerSum: number;
    discrepancyCredits: number;
    balanced: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ reports: ReconReport[]; liveCheck: typeof live }>("/api/v1/admin/reconciliation")
      .then((res) => {
        setReports(res.reports);
        setLive(res.liveCheck);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Erro na reconciliação."))
      .finally(() => setLoading(false));
  }, []);

  if (error) return <AlertBanner kind="error" title="Erro" detail={error} />;

  return (
    <div className="space-y-6">
      {live ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard label="Soma Carteiras Virtuais (Live)" value={`${live.liveWalletSum} VCR`} />
          <KpiCard label="Soma Líquida Ledger Confirmado" value={`${live.liveLedgerSum} VCR`} />
          <KpiCard
            label="Discrepância Atual"
            value={`${live.discrepancyCredits} VCR`}
            hint={live.balanced ? "BALANCED — Ledger íntegro" : "DISCREPANCY_FOUND"}
          />
        </div>
      ) : null}

      <SectionPanel title="Histórico de Relatórios de Reconciliação" subtitle="Comparação automática entre projeções de carteira e lançamentos confirmados">
        <DataTable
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
