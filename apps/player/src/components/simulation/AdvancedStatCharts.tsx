"use client";

import { memo } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import type { DataProvenance, ModelDistributionResponse, SimulationModelResult } from "@/lib/server/t02-contracts";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";

export const TheoreticalVsObservedChart = memo(function TheoreticalVsObservedChart({
  results,
  dataOrigin,
}: {
  results: SimulationModelResult[];
  dataOrigin: DataProvenance;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--foreground)]">RTP Teórico vs Observado (09B)</h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            Comparação direta entre valor esperado analítico e média amostral observada em FCRED.
          </p>
        </div>
        <ConnectivityBadge status={dataOrigin} />
      </div>

      <svg
        role="img"
        aria-label="Comparação entre RTP teórico e RTP observado por modelo"
        viewBox={`0 0 640 ${Math.max(180, results.length * 54 + 32)}`}
        className="w-full overflow-visible rounded-md border border-[var(--border)] bg-[var(--background)] p-2"
      >
        {results.map((r, idx) => {
          const y = 18 + idx * 54;
          const thW = Math.min(360, Math.max(20, r.theoretical_rtp * 340));
          const obW = Math.min(360, Math.max(20, r.observed_rtp * 340));
          return (
            <g key={`${r.model_id}-${r.sample_size}`} transform={`translate(12, ${y})`}>
              <text x={0} y={14} fill="currentColor" fontSize="12" fontWeight="600">
                {r.model_id} (N={r.sample_size.toLocaleString("pt-BR")})
              </text>
              <rect x={210} y={2} width={thW} height={11} rx={3} fill="var(--primary)" opacity={0.85} />
              <text x={216 + thW} y={11} fill="currentColor" fontSize="10">
                T {(r.theoretical_rtp * 100).toFixed(2)}%
              </text>
              <rect x={210} y={18} width={obW} height={11} rx={3} fill="var(--success)" opacity={0.9} />
              <text x={216 + obW} y={27} fill="currentColor" fontSize="10">
                Obs {(r.observed_rtp * 100).toFixed(2)}% (z={r.z_score?.toFixed(2) ?? "-"})
              </text>
            </g>
          );
        })}
      </svg>

      <table className="sr-only">
        <caption>Tabela alternativa de RTP teórico vs observado</caption>
        <thead>
          <tr>
            <th>Modelo</th>
            <th>Amostras</th>
            <th>RTP Teórico</th>
            <th>RTP Observado</th>
            <th>TVD</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <tr key={`${r.model_id}-${r.mode}`}>
              <td>{r.model_id}</td>
              <td>{r.sample_size}</td>
              <td>{(r.theoretical_rtp * 100).toFixed(4)}%</td>
              <td>{(r.observed_rtp * 100).toFixed(4)}%</td>
              <td>{r.tvd ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

export const EmpiricalCdfChart = memo(function EmpiricalCdfChart({
  distribution,
  simulationResult,
  dataOrigin,
}: {
  distribution: ModelDistributionResponse;
  simulationResult: SimulationModelResult;
  dataOrigin: DataProvenance;
}) {
  const thCdf = distribution.paytable_cdf ?? [];
  const empCdf = simulationResult.empirical_cdf;
  const maxX = Math.max(
    1,
    ...thCdf.map((p) => p.multiplier),
    ...empCdf.map((p) => p.multiplier),
  );
  const scaleX = (mult: number) => 40 + (Math.log1p(mult) / Math.log1p(maxX)) * 520;
  const scaleY = (cum: number) => 170 - cum * 145;

  const empPoints = empCdf.map((p) => `${scaleX(p.multiplier).toFixed(1)},${scaleY(p.cumulative_prob).toFixed(1)}`).join(" ");
  const thPoints = thCdf.map((p) => `${scaleX(p.multiplier).toFixed(1)},${scaleY(p.cumulative_prob).toFixed(1)}`).join(" ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--foreground)]">CDF Empírica vs Paytable Teórica</h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            Probabilidade acumulada F(x) em escala logarítmica para multiplicadores ({simulationResult.model_id}).
          </p>
        </div>
        <ConnectivityBadge status={dataOrigin} />
      </div>

      <svg
        role="img"
        aria-label={`Função de distribuição acumulada empírica e teórica de ${simulationResult.model_id}`}
        viewBox="0 0 600 200"
        className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] p-2"
      >
        <line x1={40} y1={170} x2={560} y2={170} stroke="var(--border)" strokeWidth={1} />
        <line x1={40} y1={25} x2={40} y2={170} stroke="var(--border)" strokeWidth={1} />
        {thPoints ? (
          <polyline fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeDasharray="5 3" points={thPoints} />
        ) : null}
        {empPoints ? <polyline fill="none" stroke="var(--success)" strokeWidth={2.5} points={empPoints} /> : null}
        {empCdf.map((pt) => (
          <circle
            key={pt.multiplier}
            cx={scaleX(pt.multiplier)}
            cy={scaleY(pt.cumulative_prob)}
            r={3.5}
            fill="var(--success)"
          />
        ))}
        <text x={45} y={18} fill="currentColor" fontSize="11">
          F(x) 100% · Tracejado: Paytable Teórica · Contínuo: Empírico
        </text>
      </svg>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th className="py-1.5 pr-3">Multiplicador</th>
              <th className="py-1.5 pr-3 text-right">Contagem</th>
              <th className="py-1.5 pr-3 text-right">Prob. Empírica</th>
              <th className="py-1.5 text-right">CDF Acumulada</th>
            </tr>
          </thead>
          <tbody>
            {empCdf.map((pt) => (
              <tr key={pt.multiplier} className="border-b border-[var(--border)]/60 font-mono tabular-nums">
                <td className="py-1.5 pr-3">{pt.multiplier.toFixed(2)}x</td>
                <td className="py-1.5 pr-3 text-right">{pt.count.toLocaleString("pt-BR")}</td>
                <td className="py-1.5 pr-3 text-right">{(pt.prob * 100).toFixed(4)}%</td>
                <td className="py-1.5 text-right">{(pt.cumulative_prob * 100).toFixed(4)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

export const QuantilesAndTailRiskPanel = memo(function QuantilesAndTailRiskPanel({
  result,
  dataOrigin,
}: {
  result: SimulationModelResult;
  dataOrigin: DataProvenance;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--foreground)]">
            Quantis & Indicadores de Cauda ({result.model_id} · N={result.sample_size.toLocaleString("pt-BR")})
          </h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            Transparência de variância, CVaR Top 1% / 0.1% e ETL &gt;= 40x sem ajuste individual por jogador.
          </p>
        </div>
        <ConnectivityBadge status={dataOrigin} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5 text-xs">
        {(
          [
            ["p05", result.quantiles.p05],
            ["p50 (Mediana)", result.quantiles.p50],
            ["p95", result.quantiles.p95],
            ["p99", result.quantiles.p99],
            ["p99.9", result.quantiles.p99_9],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3">
            <p className="text-[var(--muted-foreground)]">{label}</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums">{value.toFixed(2)}x</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-4 text-xs">
        <div className="rounded-md border border-[var(--border)] p-3">
          <p className="text-[var(--muted-foreground)]">CVaR Top 1%</p>
          <p className="mt-1 font-mono text-base font-semibold tabular-nums">{result.tail_risk.cvar_top_1pct.toFixed(4)}x</p>
        </div>
        <div className="rounded-md border border-[var(--border)] p-3">
          <p className="text-[var(--muted-foreground)]">CVaR Top 0.1%</p>
          <p className="mt-1 font-mono text-base font-semibold tabular-nums">{result.tail_risk.cvar_top_0_1pct.toFixed(4)}x</p>
        </div>
        <div className="rounded-md border border-[var(--border)] p-3">
          <p className="text-[var(--muted-foreground)]">ETL &gt;= 40x</p>
          <p className="mt-1 font-mono text-base font-semibold tabular-nums">{result.tail_risk.etl_40x.toFixed(6)}</p>
        </div>
        <div className="rounded-md border border-[var(--border)] p-3">
          <p className="text-[var(--muted-foreground)]">Chi² p-value / Cochran</p>
          <p className="mt-1 flex items-center gap-2 font-mono text-sm font-semibold tabular-nums">
            {result.chisquare.p_value.toFixed(4)}
            <Badge tone={result.chisquare.passed_alpha_0_01 ? "success" : "danger"}>
              {result.chisquare.cochran_grouped ? "Agrupado" : "Nominal"}
            </Badge>
          </p>
        </div>
      </div>

      <AlertBanner
        kind="warning"
        title="Limitação Estatística Obrigatória"
        detail={result.certification_disclaimer}
      />

      <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--muted-foreground)]">
        {result.analysis_limitations.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
});
