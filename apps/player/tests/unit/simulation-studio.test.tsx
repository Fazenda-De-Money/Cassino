// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ConfidenceIntervalChart, ProbabilityDistributionChart } from "@/components/simulation/ReproducibleCharts";
import { buildTheoreticalDistribution } from "@/lib/simulation/types";

afterEach(() => {
  cleanup();
});

describe("Simulation Studio Reproducible Charts", () => {
  it("calcula probabilidades teóricas exatas a partir da paytable sem RNG", () => {
    const slices = buildTheoreticalDistribution([
      {
        rule_id: "EXACT",
        description: "Face exata",
        probability_num: 1,
        probability_den: 6,
        multiplier_num: 576,
        multiplier_den: 100,
      },
    ]);
    expect(slices[0].probabilityPct).toBeCloseTo(16.6667, 3);
    expect(slices[0].multiplierText).toBe("5.76x");

    render(
      <div>
        <ProbabilityDistributionChart slices={slices} />
        <ConfidenceIntervalChart
          theoreticalRtp={0.96}
          runs={[
            {
              runId: "t2-py-10m",
              suite: "Python PCG64 (10M)",
              sampleSize: 10_000_000,
              observedRtp: 0.9594,
              zScore: -0.83,
              chiSquarePValue: 0.3619,
              ci95HalfWidth: 0.00133,
              withinCi95: true,
              sourceKind: "DOCUMENTED_FIXTURE",
            },
          ]}
        />
      </div>,
    );

    expect(screen.getByText("THEORETICAL")).toBeTruthy();
    expect(screen.getByText("DOCUMENTED_FIXTURE")).toBeTruthy();
    expect(screen.getByLabelText(/Gráfico de barras reproduzível/i)).toBeTruthy();
    expect(screen.getByLabelText(/Comparação reproduzível entre RTP teórico/i)).toBeTruthy();
  });
});
