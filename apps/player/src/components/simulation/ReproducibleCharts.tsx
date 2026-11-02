import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import type { VerificationRunRecord } from "@/lib/server/game-engine-contracts";
import type { ProbabilitySlice } from "@/lib/simulation/types";

export function ProbabilityDistributionChart({ slices }: { slices: ProbabilitySlice[] }) {
  const barHeight = 28;
  const rowGap = 12;
  const svgHeight = Math.max(80, slices.length * (barHeight + rowGap) + 16);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--foreground)]">Distribuição Analítica de Probabilidades</p>
        <ConnectivityBadge status="THEORETICAL" />
      </div>

      <svg
        role="img"
        aria-label="Gráfico de barras reproduzível das probabilidades teóricas da paytable"
        viewBox={`0 0 640 ${svgHeight}`}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] p-2"
      >
        <title>Distribuição Analítica de Probabilidades</title>
        {slices.map((slice, index) => {
          const y = 10 + index * (barHeight + rowGap);
          const width = Math.max(3, Math.round((slice.probabilityPct / 100) * 320));
          return (
            <g key={slice.ruleId} transform={`translate(0, ${y})`}>
              <text x="8" y="18" fill="var(--foreground)" fontSize="12" fontFamily="var(--font-mono)">
                {slice.ruleId.slice(0, 18)}
              </text>
              <rect x="180" y="4" width="320" height="20" rx="4" fill="var(--muted)" />
              <rect x="180" y="4" width={width} height="20" rx="4" fill="var(--primary)" />
              <text x="512" y="18" fill="var(--foreground)" fontSize="12" fontFamily="var(--font-mono)">
                {slice.probabilityPct.toFixed(4)}% · {slice.multiplierText}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ConfidenceIntervalChart({
  theoreticalRtp,
  runs,
}: {
  theoreticalRtp: number;
  runs: VerificationRunRecord[];
}) {
  const minPct = 92;
  const maxPct = 100;
  const toX = (pct: number) => Math.round(180 + ((Math.max(minPct, Math.min(maxPct, pct)) - minPct) / (maxPct - minPct)) * 390);
  const theoPct = theoreticalRtp * 100;
  const theoX = toX(theoPct);
  const svgHeight = Math.max(96, runs.length * 46 + 44);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--foreground)]">RTP Observado vs Teórico (IC 95%)</p>
        <ConnectivityBadge status={runs[0]?.sourceKind ?? "DOCUMENTED_FIXTURE"} />
      </div>

      <svg
        role="img"
        aria-label="Comparação reproduzível entre RTP teórico e execuções observadas com intervalo de confiança de 95 por cento"
        viewBox={`0 0 640 ${svgHeight}`}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] p-2"
      >
        <title>Intervalo de Confiança 95% (92% a 100%)</title>
        <line x1={theoX} y1="12" x2={theoX} y2={svgHeight - 24} stroke="var(--primary)" strokeWidth="2" strokeDasharray="4 4" />
        <text x={theoX + 6} y="20" fill="var(--primary)" fontSize="11" fontFamily="var(--font-mono)">
          Teórico {theoPct.toFixed(2)}%
        </text>
        {runs.map((run, idx) => {
          const y = 38 + idx * 42;
          const obsPct = run.observedRtp * 100;
          const halfPct = run.ci95HalfWidth * 100;
          const xLow = toX(obsPct - halfPct);
          const xHigh = toX(obsPct + halfPct);
          const xMid = toX(obsPct);
          return (
            <g key={run.runId}>
              <text x="8" y={y + 4} fill="var(--foreground)" fontSize="12" fontFamily="var(--font-mono)">
                {run.suite.slice(0, 21)}
              </text>
              <line x1={xLow} y1={y} x2={xHigh} y2={y} stroke="var(--foreground)" strokeWidth="2" />
              <line x1={xLow} y1={y - 5} x2={xLow} y2={y + 5} stroke="var(--foreground)" strokeWidth="2" />
              <line x1={xHigh} y1={y - 5} x2={xHigh} y2={y + 5} stroke="var(--foreground)" strokeWidth="2" />
              <circle cx={xMid} cy={y} r="5" fill={run.withinCi95 ? "var(--success)" : "var(--destructive)"} />
              <text x="580" y={y + 4} fill="var(--foreground)" fontSize="11" fontFamily="var(--font-mono)">
                {obsPct.toFixed(2)}%
              </text>
            </g>
          );
        })}
        <text x="180" y={svgHeight - 6} fill="var(--muted-foreground)" fontSize="11" fontFamily="var(--font-mono)">
          92%
        </text>
        <text x="560" y={svgHeight - 6} fill="var(--muted-foreground)" fontSize="11" fontFamily="var(--font-mono)">
          100%
        </text>
      </svg>
    </div>
  );
}
