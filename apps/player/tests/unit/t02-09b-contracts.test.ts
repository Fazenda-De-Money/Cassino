import { describe, expect, it } from "vitest";
import {
  buildDocumentedDistributionFixture,
  buildDocumentedSimulationReport,
  DOCUMENTED_ROUND_FIXTURES,
} from "../../src/lib/server/t02-09b-fixtures";
import {
  IndependentVerificationReportSchema,
  listForbiddenSecretKeys,
  ModelDistributionResponseSchema,
  PublicModelCatalogSchema,
  sanitizePlayerRoundView,
  SimulationReportSchema,
} from "../../src/lib/server/t02-contracts";

describe("Contratos T2 09B (Zod + STRIP_SECRETS + Fixtures Progressivas)", () => {
  it("valida PublicModelCatalog conforme fixture coinflip do Terminal 2", () => {
    const parsed = PublicModelCatalogSchema.parse({
      currency: "FCRED",
      experimental_only: true,
      models: [
        {
          model_id: "coinflip",
          version: "v1.0.0",
          name: "Cara ou Coroa Experimental",
          description: "Sorteio uniforme binário.",
          spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
          default_mode: "STANDARD",
          declared_distribution: {
            summary: "Uniforme discreta em {0, 1}",
            outcome_space_size: 2,
            atom_probability_rational: "1/2",
            partitions_space: true,
            paytable_sum_rational: "1",
          },
          possible_outcomes: [
            {
              rule_id: "WIN_MATCH",
              description: "Acerto",
              probability_num: 1,
              probability_den: 2,
              multiplier_num: 196,
              multiplier_den: 100,
            },
          ],
          modes: [
            {
              mode: "STANDARD",
              theoretical_rtp: 0.98,
              expected_value_per_unit: 0.98,
              net_ev_per_unit: -0.02,
              house_edge: 0.02,
              variance: 0.9604,
              std_dev: 0.98,
              hit_frequency: 0.5,
            },
          ],
          param_schema: {
            allow_unknown_keys: false,
            fields: [{ name: "choice", type: "string", required: true, enum: ["CARA", "COROA"] }],
          },
          render_hints: {
            renderer_kind: "coin_toss",
            experimental_only: true,
            currency: "FCRED",
            animation_hints: { faces: ["CARA", "COROA"] },
          },
          experimental_only: true,
        },
      ],
    });
    expect(parsed.models[0]?.render_hints.renderer_kind).toBe("coin_toss");
  });

  it("valida relatórios progressivos 100k -> 1M -> 10M e certification_disclaimer obrigatório", () => {
    for (const id of ["fixture-09b-100k", "fixture-09b-1m", "fixture-09b"] as const) {
      const report = SimulationReportSchema.parse(buildDocumentedSimulationReport(id));
      expect(report.results).toHaveLength(4);
      expect(report.run_metadata.seed).toBe(20260402);
      expect(report.results[3]?.model_id).toBe("slots_3x1");
      expect(report.results[3]?.tail_risk.cvar_top_0_1pct).toBeCloseTo(86.065, 3);
      expect(report.results[3]?.certification_disclaimer).toContain("NÃO equivale");
    }
  });

  it("aplica STRIP_SECRETS removendo server_seed_hex acidental em PlayerRoundView", () => {
    const tainted = {
      ...DOCUMENTED_ROUND_FIXTURES["fixture-round-001"],
      server_seed_hex: "deadbeef".repeat(8),
      active_server_seed: "do-not-leak",
    };
    expect(listForbiddenSecretKeys(tainted)).toEqual(["server_seed_hex", "active_server_seed"]);
    const sanitized = sanitizePlayerRoundView(tainted);
    expect("server_seed_hex" in sanitized).toBe(false);
    expect("active_server_seed" in sanitized).toBe(false);
    expect(sanitized.server_seed_hash).toHaveLength(64);
  });

  it("valida distribuição teórica e relatório de verificação independente", () => {
    const dist = ModelDistributionResponseSchema.parse(buildDocumentedDistributionFixture("dice"));
    expect(dist.paytable_cdf?.length).toBeGreaterThan(0);

    const ver = IndependentVerificationReportSchema.parse({
      valid: true,
      seed_commitment_match: true,
      model_digest_match: true,
      draws_match: true,
      outcome_match: true,
      payout_match: true,
    });
    expect(ver.valid).toBe(true);
  });
});
