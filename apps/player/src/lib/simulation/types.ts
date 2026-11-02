import type { CatalogModelView, PaytableEntry } from "@/lib/server/game-engine-contracts";

export type SimulationDataCategory = "THEORETICAL" | "OBSERVED_LIVE" | "DOCUMENTED_FIXTURE";

export interface ProbabilitySlice {
  ruleId: string;
  description: string;
  probabilityPct: number;
  multiplierText: string;
}

export function buildTheoreticalDistribution(paytable: PaytableEntry[]): ProbabilitySlice[] {
  return paytable.map((entry) => ({
    ruleId: entry.rule_id,
    description: entry.description,
    probabilityPct: (entry.probability_num / entry.probability_den) * 100,
    multiplierText: `${(entry.multiplier_num / entry.multiplier_den).toFixed(2)}x`,
  }));
}

export function selectModelDetail(item: CatalogModelView, selectedMode?: string) {
  const modeAnalytics =
    item.model.modes.find((m) => m.mode === selectedMode) ?? item.model.modes[0];
  return {
    modeAnalytics,
    distribution: buildTheoreticalDistribution(item.model.paytable),
  };
}
