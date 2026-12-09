"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, KpiCard, SectionPanel, Skeleton } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import {
  SYNTHETIC_ANALYTICS_SNAPSHOTS,
  type AnalyticsPeriodKey,
} from "@/lib/preview/analytics-fixtures";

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

const PERIOD_OPTIONS: ReadonlyArray<{ key: AnalyticsPeriodKey; label: string }> = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
  { key: "custom", label: "Personalizado" },
];

export default function AdminReportsReadonlyPage() {
  const [snapshot, setSnapshot] = useState<ReportDashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<AnalyticsPeriodKey>("7d");
  const [customFrom, setCustomFrom] = useState("2026-12-01");
  const [customTo, setCustomTo] = useState("2026-12-09");

  useEffect(() => {
    apiFetch<ReportDashboardSnapshot>("/api/v1/admin/dashboard")
      .then((res) => setSnapshot(res))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Falha ao carregar relatórios."));
  }, []);

  const synthetic = SYNTHETIC_ANALYTICS_SNAPSHOTS[period];

  return (
    <AppShell title="Relatórios & Telemetria (Somente Leitura)">
      {() => (
        <div className="space-y-6">
          <AlertBanner
            kind="warning"
            title="Imutabilidade de Resultados e Minimização de Dados"
            detail="A primeira seção consulta o snapshot real do PAM em modo somente leitura. A segunda seção apresenta um preview analítico agregado puramente sintético (SYNTHETIC_PREVIEW) sem rastreamento individual de usuários."
          />

          {error ? <AlertBanner kind="error" title="Erro ao consultar snapshot PAM" detail={error} /> : null}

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
                <KpiCard label="Contas Cadastradas (PAM Real)" value={snapshot.kpis.totalUsers} />
                <KpiCard label="Sessões Ativas (PAM Real)" value={snapshot.kpis.activeSessions} />
                <KpiCard label="Créditos FCRED (PAM Real)" value={snapshot.kpis.totalCredits.toLocaleString("pt-BR")} />
                <KpiCard label="Alertas Abertos (PAM Real)" value={snapshot.kpis.openAlerts} />
              </div>

              <SectionPanel
                title="Status dos Serviços Locais (Loopback Real)"
                subtitle="Sondas reais sem controle remoto ou alteração de saldos."
                action={<Badge tone="info">REAL_PROBE · PAM</Badge>}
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

          <SectionPanel
            title="Preview Analítico Agregado (Dados Sintéticos)"
            subtitle={`${synthetic.label} · Indicadores estritamente agregados para validação visual de UX.`}
            action={<Badge tone="warning">PREVIEW SINTÉTICO · NON-PRODUCTION</Badge>}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro de período analítico">
                {PERIOD_OPTIONS.map((opt) => (
                  <Button
                    key={opt.key}
                    type="button"
                    variant={period === opt.key ? "primary" : "secondary"}
                    aria-pressed={period === opt.key}
                    onClick={() => setPeriod(opt.key)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
              {period === "custom" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input type="date" aria-label="Data inicial" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                  <span className="text-xs text-[var(--muted-foreground)]">até</span>
                  <Input type="date" aria-label="Data final" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard label="1. Usuários cadastrados (Sintético)" value={synthetic.registeredUsers} />
              <KpiCard label="2. Sessões ativas (Sintético)" value={synthetic.activeSessions} />
              <KpiCard label="3. Acessos agregados (Sintético)" value={synthetic.aggregateVisits} />
              <KpiCard label="6. Disponibilidade (Sintético)" value={synthetic.serviceAvailabilityPct} />
              <KpiCard label="7. Falhas de autenticação (Sintético)" value={synthetic.authFailures} />
              <KpiCard label="8. Erros da aplicação (Sintético)" value={synthetic.appErrors} />
              <KpiCard label="9. Incidentes de segurança (Sintético)" value={synthetic.securityIncidents} />
              <KpiCard label="10. Tempo de resposta p95 (Sintético)" value={`${synthetic.p95LatencyMs} ms`} />
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold">4. Páginas mais visitadas (Agregado sintético)</h3>
                <DataTable
                  rows={[...synthetic.topPages]}
                  rowKey={(r) => r.route}
                  emptyText="Sem dados."
                  columns={[
                    { key: "label", header: "Página", render: (r) => <span className="font-medium">{r.label}</span> },
                    { key: "route", header: "Rota", render: (r) => <span className="font-mono text-xs">{r.route}</span> },
                    { key: "views", header: "Acessos", render: (r) => <span className="font-mono">{r.views}</span> },
                  ]}
                />
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">5. Demonstrações mais acessadas (Agregado sintético)</h3>
                <DataTable
                  rows={[...synthetic.topDemos]}
                  rowKey={(r) => r.slug}
                  emptyText="Sem dados."
                  columns={[
                    { key: "title", header: "Título", render: (r) => <span className="font-medium">{r.title}</span> },
                    { key: "slug", header: "Slug", render: (r) => <span className="font-mono text-xs">{r.slug}</span> },
                    { key: "sessions", header: "Sessões", render: (r) => <span className="font-mono">{r.sessions}</span> },
                  ]}
                />
              </div>
            </div>
          </SectionPanel>
        </div>
      )}
    </AppShell>
  );
}
