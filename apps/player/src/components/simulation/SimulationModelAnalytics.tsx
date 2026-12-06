"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  EmpiricalCdfChart,
  QuantilesAndTailRiskPanel,
} from "@/components/simulation/AdvancedStatCharts";
import { ConfidenceIntervalChart, ProbabilityDistributionChart } from "@/components/simulation/ReproducibleCharts";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { DataTable } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { playerFetch } from "@/lib/client/api";
import type { CatalogModelView, EngineAvailability, VerificationRunRecord } from "@/lib/server/game-engine-contracts";
import type { DataProvenance, ModelDistributionResponse, SimulationReport } from "@/lib/server/t02-contracts";
import { selectModelDetail } from "@/lib/simulation/types";

interface SingleCatalogPayload {
  currency: "FCRED";
  engineStatus: EngineAvailability;
  engineEndpoint: string;
  checkedAt: string;
  item: CatalogModelView;
}

export interface SimulationModelAnalyticsProps {
  modelId: string;
}

/** Área analítica sob demanda (carregada fora do JS inicial do palco — Sprint C P08). */
export function SimulationModelAnalytics({ modelId }: SimulationModelAnalyticsProps) {
  const [selectedMode, setSelectedMode] = useState<string>("");
  const [experimentId, setExperimentId] = useState<string>("fixture-09b");

  const { data, isLoading, error } = useQuery({
    queryKey: ["catalog", modelId],
    queryFn: () => playerFetch<SingleCatalogPayload>(`/api/catalog/${encodeURIComponent(modelId)}`),
    retry: false,
  });

  const { data: distPayload } = useQuery({
    queryKey: ["model-distribution", modelId],
    queryFn: () =>
      playerFetch<{
        dataOrigin: DataProvenance;
        studioDataSource?: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
        distribution: ModelDistributionResponse;
      }>(`/api/models/${encodeURIComponent(modelId)}/distribution`),
    retry: false,
  });

  const { data: simList } = useQuery({
    queryKey: ["simulations", "list"],
    queryFn: () =>
      playerFetch<{
        studioDataSource?: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
        experiments: Array<{ experiment_id: string; total_samples_processed?: number }>;
      }>("/api/simulations"),
    retry: false,
  });

  const liveExperiments = simList?.studioDataSource === "LIVE_READ_ONLY" ? simList.experiments : [];
  const activeExperimentId =
    experimentId === "fixture-09b" && liveExperiments.length > 0 ? liveExperiments[0].experiment_id : experimentId;

  const { data: simPayload } = useQuery({
    queryKey: ["simulations", "report", activeExperimentId],
    queryFn: () =>
      playerFetch<{
        dataOrigin: DataProvenance;
        studioDataSource?: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" | "UNAVAILABLE";
        report: SimulationReport;
      }>(`/api/simulations/${encodeURIComponent(activeExperimentId)}`),
    retry: false,
  });

  const modelSimResult = simPayload?.report.results.find((r) => r.model_id === modelId);
  const item = data?.item;
  const detail = item ? selectModelDetail(item, selectedMode || item.model.default_mode) : null;

  if (isLoading) {
    return <Skeleton className="h-48" />;
  }

  if (error || !item || !detail) {
    return (
      <AlertBanner
        kind="error"
        title="Consulta analítica indisponível"
        detail={error instanceof Error ? error.message : `Modelo '${modelId}' indisponível.`}
      />
    );
  }

  return (
    <div className="space-y-5" data-testid="simulation-secondary-analytics">
      <Card>
        <CardHeader
          title={`${item.model.name} (${item.model.version})`}
          subtitle={item.model.distribution_summary}
          action={<ConnectivityBadge status={item.dataOrigin} />}
        />

        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full max-w-xs">
            <Select
              label="Modo matemático analisado"
              value={detail.modeAnalytics.mode}
              onChange={(e) => setSelectedMode(e.target.value)}
            >
              {item.model.modes.map((m) => (
                <option key={m.mode} value={m.mode}>
                  {m.mode}
                </option>
              ))}
            </Select>
          </div>
          <Link
            href="/simulation"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 text-sm font-semibold text-[var(--foreground)]"
          >
            Abrir Estúdio Completo
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["RTP Teórico", `${(detail.modeAnalytics.theoretical_rtp * 100).toFixed(4)}%`],
            ["House Edge", `${(detail.modeAnalytics.house_edge * 100).toFixed(4)}%`],
            ["Variância", detail.modeAnalytics.variance.toFixed(4)],
            ["Desvio Padrão", detail.modeAnalytics.std_dev.toFixed(4)],
            ["Hit Frequency", `${(detail.modeAnalytics.hit_frequency * 100).toFixed(2)}%`],
          ].map(([label, val]) => (
            <div key={label} className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
              <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
              <p className="font-mono text-base font-semibold tabular-nums">{val}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <ProbabilityDistributionChart slices={detail.distribution} />
        </Card>
        <Card>
          <ConfidenceIntervalChart theoreticalRtp={detail.modeAnalytics.theoretical_rtp} runs={item.verificationHistory} />
        </Card>
      </div>

      {distPayload && modelSimResult ? (
        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="w-full max-w-xs">
                <Select
                  label="Escala amostral comparativa"
                  value={activeExperimentId}
                  onChange={(e) => setExperimentId(e.target.value)}
                >
                  {liveExperiments.map((exp) => (
                    <option key={exp.experiment_id} value={exp.experiment_id}>
                      {exp.experiment_id} (LIVE_READ_ONLY · {(exp.total_samples_processed ?? 0).toLocaleString("pt-BR")})
                    </option>
                  ))}
                  <option value="fixture-09b-100k">100.000 amostras (SYNTHETIC_FIXTURE · 09B)</option>
                  <option value="fixture-09b-1m">1.000.000 amostras (SYNTHETIC_FIXTURE · 09B)</option>
                  <option value="fixture-09b">10.000.000 amostras (SYNTHETIC_FIXTURE · 09B)</option>
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ConnectivityBadge status={simPayload?.studioDataSource ?? simPayload?.dataOrigin ?? "SYNTHETIC_FIXTURE"} />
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
            <EmpiricalCdfChart
              distribution={distPayload.distribution}
              simulationResult={modelSimResult}
              dataOrigin={simPayload?.dataOrigin ?? distPayload.dataOrigin}
            />
          </Card>

          <Card>
            <QuantilesAndTailRiskPanel
              result={modelSimResult}
              dataOrigin={simPayload?.dataOrigin ?? "DOCUMENTED_FIXTURE"}
            />
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Histórico de Verificações Estatísticas"
          subtitle="Resultados reproduzíveis com intervalo de confiança 95% e teste qui-quadrado."
          action={<ConnectivityBadge status={item.verificationHistory[0]?.sourceKind ?? "DOCUMENTED_FIXTURE"} />}
        />
        <DataTable<VerificationRunRecord>
          caption="Execuções estatísticas de verificação"
          rows={item.verificationHistory}
          rowKey={(r) => r.runId}
          columns={[
            { key: "suite", header: "Suíte / Motor", render: (r) => <span className="font-semibold">{r.suite}</span> },
            {
              key: "n",
              header: "Amostra (N)",
              align: "right",
              render: (r) => <span className="font-mono tabular-nums">{r.sampleSize.toLocaleString("pt-BR")}</span>,
            },
            {
              key: "obs",
              header: "RTP Observado",
              align: "right",
              render: (r) => <span className="font-mono tabular-nums">{(r.observedRtp * 100).toFixed(4)}%</span>,
            },
            { key: "z", header: "z-score", align: "right", render: (r) => <span className="font-mono tabular-nums">{r.zScore.toFixed(2)}</span> },
            {
              key: "p",
              header: "p-valor chi²",
              align: "right",
              render: (r) => <span className="font-mono tabular-nums">{r.chiSquarePValue.toFixed(4)}</span>,
            },
            {
              key: "ci",
              header: "IC 95%",
              render: (r) => <Badge tone={r.withinCi95 ? "success" : "danger"}>{r.withinCi95 ? "Dentro do IC95%" : "Fora do IC95%"}</Badge>,
            },
          ]}
        />
      </Card>
    </div>
  );
}
