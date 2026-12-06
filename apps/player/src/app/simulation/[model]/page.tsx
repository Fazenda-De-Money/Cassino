"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { EmeraldStageWorkspace } from "@/components/presentation-05d/EmeraldStageWorkspace";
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
import type { PresentationModelId } from "@/lib/presentation/event-book-types";
import type { CatalogModelView, EngineAvailability, VerificationRunRecord } from "@/lib/server/game-engine-contracts";
import type { DataProvenance, ModelDistributionResponse, SimulationReport } from "@/lib/server/t02-contracts";
import { selectModelDetail } from "@/lib/simulation/types";

const CANONICAL_STAGE_MODELS = new Set<PresentationModelId>([
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
]);

interface SingleCatalogPayload {
  currency: "FCRED";
  engineStatus: EngineAvailability;
  engineEndpoint: string;
  checkedAt: string;
  item: CatalogModelView;
}

export default function SimulationModelDetailPage() {
  const router = useRouter();
  const params = useParams<{ model: string }>();
  const modelId = params?.model ?? "dice";
  const canonicalModelId: PresentationModelId = CANONICAL_STAGE_MODELS.has(modelId as PresentationModelId)
    ? (modelId as PresentationModelId)
    : "dice";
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

  return (
    <PlayerShell
      title={item ? `Simulation Studio — ${item.model.name}` : `Simulation Studio — ${modelId}`}
      subtitle="Inspeção matemática completa, paytable analítica, histórico de verificação e camada visual desacoplada."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/simulation"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            Voltar ao comparativo
          </Link>
          {item ? <ConnectivityBadge status={item.dataOrigin} /> : null}
        </div>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : error || !item || !detail ? (
          <AlertBanner
            kind="error"
            title="Modelo não encontrado ou falha na consulta"
            detail={error instanceof Error ? error.message : `Modelo '${modelId}' indisponível.`}
          />
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader
                title={`${item.model.name} (${item.model.version})`}
                subtitle={item.model.distribution_summary}
                action={<ConnectivityBadge status="THEORETICAL" label={`Digest ${item.model.spec_digest.slice(0, 12)}...`} />}
              />

              <div className="mb-4 max-w-xs">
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

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">RTP Teórico</p>
                  <p className="font-mono text-lg font-semibold tabular-nums">
                    {(detail.modeAnalytics.theoretical_rtp * 100).toFixed(4)}%
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">House Edge</p>
                  <p className="font-mono text-lg font-semibold tabular-nums">
                    {(detail.modeAnalytics.house_edge * 100).toFixed(4)}%
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">Variância</p>
                  <p className="font-mono text-lg font-semibold tabular-nums">
                    {detail.modeAnalytics.variance.toFixed(4)}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">Desvio Padrão</p>
                  <p className="font-mono text-lg font-semibold tabular-nums">
                    {detail.modeAnalytics.std_dev.toFixed(4)}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">Hit Frequency</p>
                  <p className="font-mono text-lg font-semibold tabular-nums">
                    {(detail.modeAnalytics.hit_frequency * 100).toFixed(2)}%
                  </p>
                </div>
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <ProbabilityDistributionChart slices={detail.distribution} />
              </Card>
              <Card>
                <ConfidenceIntervalChart
                  theoreticalRtp={detail.modeAnalytics.theoretical_rtp}
                  runs={item.verificationHistory}
                />
              </Card>
            </div>

            {distPayload && modelSimResult ? (
              <div className="space-y-6">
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

            {CANONICAL_STAGE_MODELS.has(modelId as PresentationModelId) ? (
              <EmeraldStageWorkspace
                initialModelId={canonicalModelId}
                embedded
                onNavigateModel={(nextModel) => router.push(`/simulation/${nextModel}`)}
              />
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
        )}
      </div>
    </PlayerShell>
  );
}
