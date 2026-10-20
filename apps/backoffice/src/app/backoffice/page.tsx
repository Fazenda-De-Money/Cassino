"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, KpiCard, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface DashboardResponse {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    activeSessions: number;
    openAlerts: number;
    pendingApprovals: number;
    totalCredits: number;
    totalPoints: number;
  };
  recentAudit: Array<{
    seq: number;
    id: string;
    created_at: string;
    actor_role: string;
    action: string;
    resource_type: string;
    outcome: string;
  }>;
  recentAlerts: Array<{
    id: string;
    created_at: string;
    severity: string;
    alert_type: string;
    summary: string;
    status: string;
  }>;
}

function DashboardContent() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardResponse>("/api/v1/admin/dashboard")
      .then(setData)
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Erro ao carregar dashboard."))
      .finally(() => setLoading(false));
  }, []);

  if (error) {
    return <AlertBanner kind="error" title="Acesso ou falha no Dashboard" detail={error} />;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Contas Sintéticas Ativas" value={data ? `${data.kpis.activeUsers}/${data.kpis.totalUsers}` : "…"} />
        <KpiCard label="Sessões Ativas" value={data?.kpis.activeSessions ?? "…"} />
        <KpiCard label="Alertas Abertos" value={data?.kpis.openAlerts ?? "…"} hint="Segurança e risco" />
        <KpiCard label="Aprovações Maker-Checker" value={data?.kpis.pendingApprovals ?? "…"} hint="Aguardando 2º operador" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <KpiCard
          label="Total em Carteiras Virtuais (Ledger)"
          value={data ? `${data.kpis.totalCredits} VCR` : "…"}
          hint="Créditos virtuais imutáveis via back-office"
        />
        <KpiCard
          label="Pontos Rewards em Circulação"
          value={data ? `${data.kpis.totalPoints} PTS` : "…"}
          hint="Separados do ledger e não conversíveis"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionPanel title="Últimos Eventos de Auditoria">
          <DataTable
            loading={loading}
            rows={data?.recentAudit ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: "seq", header: "#", render: (r) => <span className="font-mono text-xs">{r.seq}</span> },
              { key: "act", header: "Ação", render: (r) => <span className="font-mono text-xs">{r.action}</span> },
              { key: "role", header: "Papel", render: (r) => <Badge>{r.actor_role || "SYSTEM"}</Badge> },
              {
                key: "out",
                header: "Status",
                render: (r) => <Badge tone={r.outcome === "SUCCESS" ? "success" : "danger"}>{r.outcome}</Badge>,
              },
            ]}
          />
        </SectionPanel>

        <SectionPanel title="Alertas Recentes de Segurança">
          <DataTable
            loading={loading}
            rows={data?.recentAlerts ?? []}
            rowKey={(r) => r.id}
            columns={[
              {
                key: "sev",
                header: "Severidade",
                render: (r) => (
                  <Badge tone={r.severity === "CRITICAL" || r.severity === "HIGH" ? "danger" : "warning"}>
                    {r.severity}
                  </Badge>
                ),
              },
              { key: "tp", header: "Tipo", render: (r) => <span className="font-mono text-xs">{r.alert_type}</span> },
              { key: "sum", header: "Resumo", render: (r) => <span className="text-xs">{r.summary}</span> },
              { key: "st", header: "Estado", render: (r) => <Badge>{r.status}</Badge> },
            ]}
          />
        </SectionPanel>
      </div>
    </div>
  );
}

export default function BackofficeDashboardPage() {
  return <AppShell mode="backoffice" title="A. Dashboard Operacional">{() => <DashboardContent />}</AppShell>;
}
