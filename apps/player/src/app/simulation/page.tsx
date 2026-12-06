"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { QuantilesAndTailRiskPanel, TheoreticalVsObservedChart } from "@/components/simulation/AdvancedStatCharts";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { playerFetch } from "@/lib/client/api";
import type { CatalogModelView, CatalogResponsePayload } from "@/lib/server/game-engine-contracts";
import type { DataProvenance, SimulationReport } from "@/lib/server/t02-contracts";

interface SimListPayload {
  dataOrigin: DataProvenance;
  studioDataSource?: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
  serviceStatus: string;
  detail: string;
  experiments: Array<{ experiment_id: string; total_samples_processed?: number }>;
}

interface SimReportPayload {
  dataOrigin: DataProvenance;
  studioDataSource?: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
  serviceStatus: string;
  detail: string;
  report: SimulationReport;
}

export default function SimulationStudioPage() {
  const [experimentId, setExperimentId] = useState("fixture-09b");
  const { data, isLoading, error } = useQuery({
    queryKey: ["catalog"],
    queryFn: () => playerFetch<CatalogResponsePayload>("/api/catalog"),
  });

  const { data: simList } = useQuery({
    queryKey: ["simulations", "list"],
    queryFn: () => playerFetch<SimListPayload>("/api/simulations"),
  });

  const activeExperimentId = simList?.experiments?.length
    ? simList.experiments.some((exp) => exp.experiment_id === experimentId)
      ? experimentId
      : simList.experiments[0].experiment_id
    : experimentId;

  const { data: simReport } = useQuery({
    queryKey: ["simulations", "report", activeExperimentId],
    queryFn: () => playerFetch<SimReportPayload>(`/api/simulations/${encodeURIComponent(activeExperimentId)}`),
  });

  const highlightedResult = simReport?.report.results.find((r) => r.model_id === "slots_3x1") ?? simReport?.report.results[0];

  return (
    <PlayerShell
      title="Simulation Studio"
      subtitle="Análise matemática comparativa, validação progressiva 100k → 1M → 10M, CDF empírica e caudas CVaR/ETL."
    >
      <div className="space-y-6">
        <AlertBanner
          kind="info"
          title="Transparência estatística e origem dos dados"
          detail="Os experimentos abaixo diferenciam explicitamente medições LIVE_READ_ONLY do serviço de relatórios e artefatos DOCUMENTED_FIXTURE (PCG64 offline, sem certificação formal de RNG)."
        />

        {error ? (
          <AlertBanner kind="error" title="Falha ao carregar Simulation Studio" detail="Erro ao consultar /api/catalog." />
        ) : null}

        <Card>
          <CardHeader
            title="Validação Progressiva 09B & Exportação"
            subtitle="Alterne entre escalas amostrais para observar redução de TVD e convergência de qui-quadrado."
            action={simReport ? <ConnectivityBadge status={simReport.studioDataSource ?? simReport.dataOrigin} /> : null}
          />
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-xs">
              <Select
                label="Experimento / Escala Amostral"
                value={activeExperimentId}
                onChange={(e) => setExperimentId(e.target.value)}
              >
                {(simList?.experiments ?? [{ experiment_id: "fixture-09b" }]).map((exp) => (
                  <option key={exp.experiment_id} value={exp.experiment_id}>
                    {exp.experiment_id}
                    {exp.total_samples_processed ? ` (${exp.total_samples_processed.toLocaleString("pt-BR")} rodadas)` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["json", "csv", "jsonl"] as const).map((fmt) => (
                <a
                  key={fmt}
                  href={`/api/simulations/${encodeURIComponent(activeExperimentId)}/export?format=${fmt}`}
                  className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
                >
                  Exportar {fmt.toUpperCase()}
                </a>
              ))}
            </div>
          </div>

          {simReport ? (
            <TheoreticalVsObservedChart results={simReport.report.results} dataOrigin={simReport.dataOrigin} />
          ) : (
            <Skeleton className="h-72" label="Carregando comparativo RTP 09B" />
          )}
        </Card>

        {simReport && highlightedResult ? (
          <Card>
            <QuantilesAndTailRiskPanel result={highlightedResult} dataOrigin={simReport.dataOrigin} />
          </Card>
        ) : (
          <Skeleton className="h-64" label="Carregando quantis e indicadores CVaR/ETL" />
        )}

        <Card>
          <CardHeader
            title="Comparativo dos Modelos Matemáticos (v1.0.0)"
            subtitle="Selecione qualquer modelo para abrir gráficos de CDF empírica, paytable, IC 95% e renderizador PixiJS/SVG."
            action={data ? <ConnectivityBadge status={data.engineStatus} /> : null}
          />

          <DataTable<CatalogModelView>
            caption="Resumo analítico dos 4 modelos matemáticos experimentais"
            loading={isLoading}
            rows={data?.models ?? []}
            rowKey={(item) => item.model.id}
            columns={[
              {
                key: "name",
                header: "Modelo",
                render: (item) => (
                  <div>
                    <Link
                      href={`/simulation/${item.model.id}`}
                      className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                    >
                      {item.model.name}
                    </Link>
                    <p className="font-mono text-xs text-[var(--muted-foreground)]">
                      {item.model.id} · {item.model.version}
                    </p>
                  </div>
                ),
              },
              {
                key: "rtp",
                header: "RTP Teórico",
                align: "right",
                render: (item) => (
                  <span className="font-mono tabular-nums">
                    {(item.model.modes[0].theoretical_rtp * 100).toFixed(4)}%
                  </span>
                ),
              },
              {
                key: "edge",
                header: "House Edge",
                align: "right",
                render: (item) => (
                  <span className="font-mono tabular-nums">{(item.model.modes[0].house_edge * 100).toFixed(4)}%</span>
                ),
              },
              {
                key: "stddev",
                header: "Desvio Padrão",
                align: "right",
                render: (item) => <span className="font-mono tabular-nums">{item.model.modes[0].std_dev.toFixed(4)}</span>,
              },
              {
                key: "origin",
                header: "Origem",
                render: (item) => <ConnectivityBadge status={item.dataOrigin} />,
              },
            ]}
          />
        </Card>
      </div>
    </PlayerShell>
  );
}
