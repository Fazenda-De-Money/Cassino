"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, KpiCard, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface ServiceProbeView {
  id: string;
  label: string;
  endpoint: string;
  status: DataSourceStatusKind;
  latencyMs: number | null;
  detail: string;
  dataOrigin: DataSourceStatusKind;
  authMode?: DataSourceStatusKind;
  dependencies?: { postgres?: string; redis?: string };
  checkedAt: string;
}

interface DashboardResponse {
  dataOrigin?: DataSourceStatusKind;
  servicesHealth?: ServiceProbeView[];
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardResponse>("/api/v1/admin/dashboard");
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (error) {
    return <AlertBanner kind="error" title="Acesso ou falha no Dashboard" detail={error} />;
  }

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Status dos Serviços Locais"
        subtitle="Conectividade real e estado de autenticação verificados no BFF sem métricas fictícias"
        action={
          <Button variant="secondary" onClick={load} disabled={loading}>
            Atualizar Saúde
          </Button>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {(data?.servicesHealth ?? []).map((svc) => (
            <div key={svc.id} className="rounded-lg border bg-[var(--muted)]/40 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{svc.label}</span>
                <DataSourceBadge kind={svc.status} />
              </div>
              <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                {svc.endpoint} {svc.latencyMs !== null ? `· ${svc.latencyMs}ms` : ""}
              </p>
              <p className="mt-1.5 text-xs">{svc.detail}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <DataSourceBadge kind={svc.dataOrigin} />
                {svc.authMode ? <DataSourceBadge kind={svc.authMode} /> : null}
                {svc.dependencies?.postgres ? (
                  <Badge tone="neutral">PG: {svc.dependencies.postgres}</Badge>
                ) : null}
                {svc.dependencies?.redis ? (
                  <Badge tone={svc.dependencies.redis === "up" ? "success" : "warning"}>
                    Redis: {svc.dependencies.redis}
                  </Badge>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </SectionPanel>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
        <span>Indicadores operacionais abaixo originam do banco local PAM:</span>
        <DataSourceBadge kind={data?.dataOrigin ?? "SIMULATED_PAM_LOCAL"} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Contas Sintéticas Ativas" value={data ? `${data.kpis.activeUsers}/${data.kpis.totalUsers}` : "…"} />
        <KpiCard label="Sessões Ativas" value={data?.kpis.activeSessions ?? "…"} />
        <KpiCard label="Alertas Abertos" value={data?.kpis.openAlerts ?? "…"} hint="Segurança e risco" />
        <KpiCard label="Aprovações Maker-Checker" value={data?.kpis.pendingApprovals ?? "…"} hint="Aguardando 2º operador" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <KpiCard
          label="Total em Carteiras Locais (PAM Simulado)"
          value={data ? `${data.kpis.totalCredits} VCR` : "…"}
          hint="Créditos sintéticos locais (não substitui o ledger FCRED)"
        />
        <KpiCard
          label="Pontos Rewards em Circulação"
          value={data ? `${data.kpis.totalPoints} PTS` : "…"}
          hint="Separados do ledger e não conversíveis"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <SectionPanel title="Últimos Eventos de Auditoria">
            <DataTable
              caption="Últimos eventos de auditoria do PAM"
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
        </div>

        <div className="min-w-0">
          <SectionPanel title="Alertas Recentes de Segurança">
            <DataTable
              caption="Alertas recentes de segurança"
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
    </div>
  );
}

export default function BackofficeDashboardPage() {
  return <AppShell mode="backoffice" title="A. Dashboard Operacional">{() => <DashboardContent />}</AppShell>;
}
