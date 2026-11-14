// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  EmpiricalCdfChart,
  QuantilesAndTailRiskPanel,
  TheoreticalVsObservedChart,
} from "@/components/simulation/AdvancedStatCharts";
import type { ModelDistributionResponse, SimulationModelResult } from "@/lib/server/t02-contracts";

afterEach(() => {
  cleanup();
});

const SAMPLE_RESULT: SimulationModelResult = {
  model_id: "slots_3x1",
  version: "v1.0.0",
  mode: "STANDARD",
  sample_size: 10_000_000,
  theoretical_rtp: 0.958229,
  observed_rtp: 0.959877,
  observed_variance: 28.459,
  observed_std: 5.3347,
  z_score: 0.99,
  tvd: 0.000153,
  quantiles: { p05: 0, p50: 0, p95: 4, p99: 10, p99_9: 50 },
  empirical_cdf: [
    { multiplier: 0, count: 8738000, prob: 0.8738, cumulative_prob: 0.8738 },
    { multiplier: 4, count: 951000, prob: 0.0951, cumulative_prob: 0.9689 },
    { multiplier: 800, count: 9000, prob: 0.0009, cumulative_prob: 1.0 },
  ],
  tail_risk: { cvar_top_1pct: 21.9251, cvar_top_0_1pct: 86.065, etl_40x: 0.092435, max_observed_multiplier: 800 },
  chisquare: { statistic: 12.0, p_value: 0.15, degrees_of_freedom: 8, cochran_grouped: false, passed_alpha_0_01: true },
  analysis_limitations: ["Simulações PCG64 não substituem crypto/rand."],
  certification_disclaimer: "AVISO: Aprovação estatística NÃO equivale à certificação criptográfica.",
};

const SAMPLE_DIST: ModelDistributionResponse = {
  model_id: "slots_3x1",
  version: "v1.0.0",
  spec_digest: "aa".repeat(32),
  declared_distribution: { summary: "3 rolos independentes", outcome_space_size: 32768 },
  possible_outcomes: [
    { rule_id: "LOSS", description: "Sem prêmio", probability_num: 7, probability_den: 8, multiplier_num: 0, multiplier_den: 1 },
  ],
  modes: [{ mode: "STANDARD", theoretical_rtp: 0.9582, house_edge: 0.0418, variance: 28.4, std_dev: 5.33, hit_frequency: 0.126 }],
  paytable_cdf: [
    { multiplier: 0, probability: 0.8738, cumulative_prob: 0.8738 },
    { multiplier: 800, probability: 0.1262, cumulative_prob: 1.0 },
  ],
};

describe("Advanced Simulation Studio Charts (09B / 09C)", () => {
  it("renderiza comparativo RTP teórico vs observado com etiqueta de origem e tabela acessível", () => {
    render(<TheoreticalVsObservedChart results={[SAMPLE_RESULT]} dataOrigin="DOCUMENTED_FIXTURE" />);
    expect(screen.getByRole("heading", { name: /RTP Teórico vs Observado/i })).toBeTruthy();
    expect(screen.getByText("DOCUMENTED_FIXTURE")).toBeTruthy();
    expect(screen.getByText(/Tabela alternativa/i)).toBeTruthy();
  });

  it("renderiza CDF empírica vs paytable teórica, quantis, CVaR e disclaimer obrigatório", () => {
    render(<EmpiricalCdfChart distribution={SAMPLE_DIST} simulationResult={SAMPLE_RESULT} dataOrigin="DOCUMENTED_FIXTURE" />);
    expect(screen.getByText(/CDF Empírica vs Paytable Teórica/i)).toBeTruthy();
    expect(screen.getByText(/800\.00x/)).toBeTruthy();

    render(<QuantilesAndTailRiskPanel result={SAMPLE_RESULT} dataOrigin="DOCUMENTED_FIXTURE" />);
    expect(screen.getByText(/CVaR Top 0\.1%/i)).toBeTruthy();
    expect(screen.getByText("86.0650x")).toBeTruthy();
    expect(screen.getByText(/NÃO equivale à certificação criptográfica/i)).toBeTruthy();
  });
});
