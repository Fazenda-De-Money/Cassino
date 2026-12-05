"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, KpiCard, SectionPanel, Skeleton } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface ReportServiceProbe {
  id: string;
  label: string;
  endpoint: string;
  status: DataSourceStatusKind;
  detail: string;
}

interface ReportDashboardSnapshot {
  servicesHealth?: ReportServiceProbe[];
  kpis: {
    totalUsers: number;
    activeSessions: number;
    openAlerts: number;
    totalCredits: number;
    totalPoints: number;
  };
}

export default function AdminReportsReadonlyPage() {
  const [snapshot, setSnapshot] = useState<ReportDashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ReportDashboardSnapshot>("/api/v1/admin/dashboard")
      .then((res) => setSnapshot(res))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Falha ao carregar relatórios."));
  }, []);

  return (
    <AppShell title="Relatórios Sintéticos (Somente Leitura)">
      {() => (
        <>
          <AlertBanner
            kind="warning"
            title="Imutabilidade de Resultados e Ledger"
            detail="Este módulo exibe apenas consolidados operacionais e estado dos serviços loopback. Alteração retroativa de resultados ou edição direta de saldos/ledger são proibidas."
          />

          {error ? <AlertBanner kind="error" title="Erro ao consultar snapshot" detail={error} /> : null}

          {!snapshot ? (
            <div className="grid gap-4 sm:grid-cols-4">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard label="Contas Sintéticas" value={snapshot.kpis.totalUsers} />
                <KpiCard label="Sessões Ativas" value={snapshot.kpis.activeSessions} />
                <KpiCard label="Créditos Virtuais (VCR)" value={snapshot.kpis.totalCredits.toLocaleString("pt-BR")} />
                <KpiCard label="Alertas Abertos" value={snapshot.kpis.openAlerts} />
              </div>

              <SectionPanel
                title="Status dos Serviços Locais (Loopback)"
                subtitle="Monitoramento passivo sem controle remoto ou alteração de saldos."
                action={<Badge tone="info">READ_ONLY · SNAPSHOT</Badge>}
              >
                <DataTable
                  rows={snapshot.servicesHealth ?? []}
                  rowKey={(r) => r.id}
                  emptyText="Nenhuma sonda registrada."
                  columns={[
                    { key: "label", header: "Serviço", render: (r) => <span className="font-medium">{r.label}</span> },
                    { key: "endpoint", header: "Endpoint", render: (r) => <span className="font-mono text-xs">{r.endpoint}</span> },
                    { key: "status", header: "Estado", render: (r) => <DataSourceBadge kind={r.status} /> },
                    { key: "detail", header: "Diagnóstico", render: (r) => <span className="text-xs">{r.detail}</span> },
                  ]}
                />
              </SectionPanel>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
