import type { EventBookV1 } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";

export const POC_INITIAL_CREDITS_MINOR = 100_000; // 1.000,00 FCRED fictício
const MAX_SAFE_MINOR = Number.MAX_SAFE_INTEGER;

export interface PocScenarioMeta {
  readonly index: number;
  readonly id: string;
  readonly label: string;
}

export interface PocSyntheticSessionResponse {
  readonly session_id: string;
  readonly data_source: "LOCAL_FIXTURE_BACKEND_13D1";
  readonly real_money_enabled: false;
  readonly ledger_connected: false;
  readonly currency: "FCRED";
  readonly initial_credits_minor: number;
  readonly scenarios: readonly PocScenarioMeta[];
}

export interface PocDemoRoundResponse {
  readonly data_source: "LOCAL_FIXTURE_BACKEND_13D1";
  readonly real_money_enabled: false;
  readonly ledger_connected: false;
  readonly scenario_index: number;
  readonly scenario_label: string;
  readonly credits_before_minor: number;
  readonly credits_after_minor: number;
  readonly demo_delta_minor: number;
  readonly event_book: EventBookV1;
}

export function createSyntheticSession(): PocSyntheticSessionResponse {
  const fixtures = getFixturesForModel("slots_3x1");
  return {
    session_id: "poc-13d1-synth-session",
    data_source: "LOCAL_FIXTURE_BACKEND_13D1",
    real_money_enabled: false,
    ledger_connected: false,
    currency: "FCRED",
    initial_credits_minor: POC_INITIAL_CREDITS_MINOR,
    scenarios: fixtures.map((item, index) => ({
      index,
      id: item.id,
      label: item.label,
    })),
  };
}

export function resolveSyntheticDemoRound(
  scenarioIndex: number,
  currentCreditsMinor: number,
): PocDemoRoundResponse {
  const fixtures = getFixturesForModel("slots_3x1");
  if (!Number.isInteger(scenarioIndex) || scenarioIndex < 0 || scenarioIndex >= fixtures.length) {
    throw new RangeError("Índice de cenário sintético inválido.");
  }
  if (
    !Number.isSafeInteger(currentCreditsMinor) ||
    currentCreditsMinor < 0 ||
    currentCreditsMinor > MAX_SAFE_MINOR
  ) {
    throw new RangeError("Saldo fictício inicial inválido.");
  }

  const chosen = fixtures[scenarioIndex]!;
  const summary = chosen.book.authoritative_summary;
  const stakeMinor = summary.stake_minor;
  const payoutMinor = summary.payout_minor;
  const baseCredits = currentCreditsMinor < stakeMinor ? POC_INITIAL_CREDITS_MINOR : currentCreditsMinor;
  const demoDeltaMinor = payoutMinor - stakeMinor;
  const creditsAfterMinor = Math.max(0, Math.min(MAX_SAFE_MINOR, baseCredits + demoDeltaMinor));

  return {
    data_source: "LOCAL_FIXTURE_BACKEND_13D1",
    real_money_enabled: false,
    ledger_connected: false,
    scenario_index: scenarioIndex,
    scenario_label: chosen.label,
    credits_before_minor: baseCredits,
    credits_after_minor: creditsAfterMinor,
    demo_delta_minor: demoDeltaMinor,
    event_book: chosen.book,
  };
}
