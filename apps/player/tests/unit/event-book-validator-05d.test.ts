import { describe, expect, it } from "vitest";
import { validateEducationalParams } from "@/lib/presentation/catalog-v1";
import { ALL_SYNTHETIC_FIXTURES, DATA_SOURCE } from "@/lib/presentation/fixtures";
import { formatFcredMinor, validateEventBookV1 } from "@/lib/presentation/validate-event-book";

describe("EventBook v1 + CATALOG_V1 validator (Mission 05D)", () => {
  it("valida todas as 12 fixtures congeladas do Terminal 2 com DATA_SOURCE = SYNTHETIC_FIXTURE", () => {
    expect(DATA_SOURCE).toBe("SYNTHETIC_FIXTURE");
    expect(ALL_SYNTHETIC_FIXTURES).toHaveLength(12);

    for (const entry of ALL_SYNTHETIC_FIXTURES) {
      expect(entry.dataSource).toBe("SYNTHETIC_FIXTURE");
      const res = validateEventBookV1(entry.book);
      expect(res.valid, `${entry.id}: ${res.errors.join("; ")}`).toBe(true);
      expect(res.errors).toEqual([]);
    }
  });

  it("rejeita payloads adulterados em modo fail-closed", () => {
    const base = ALL_SYNTHETIC_FIXTURES[0]!.book;

    expect(validateEventBookV1({ ...base, real_money_enabled: true }).valid).toBe(false);
    expect(validateEventBookV1({ ...base, currency: "BRL" }).valid).toBe(false);
    expect(validateEventBookV1({ ...base, ops: base.ops.slice(0, 5) }).valid).toBe(false);
    expect(
      validateEventBookV1({
        ...base,
        authoritative_summary: { ...base.authoritative_summary, payout_minor: 9999 },
      }).valid,
    ).toBe(false);
    expect(
      validateEventBookV1({
        ...base,
        ops: [
          base.ops[0],
          { ...base.ops[1], kind: "unknown_op" },
          base.ops[2],
          base.ops[3],
          base.ops[4],
          base.ops[5],
        ],
      }).valid,
    ).toBe(false);
    expect(
      validateEventBookV1({
        ...base,
        presentation: { ...base.presentation, fallback_renderer: "text_summary" },
      }).valid,
    ).toBe(false);
  });

  it("rejeita parâmetros fora do CATALOG_V1 e formata FCRED", () => {
    expect(validateEducationalParams("roulette_eu", { mode: "RED", stakeMinor: 1000 }).valid).toBe(true);
    expect(validateEducationalParams("roulette_eu", { mode: "INVALID_MODE", stakeMinor: 1000 }).valid).toBe(false);
    expect(validateEducationalParams("slots_3x1", { mode: "STANDARD", stakeMinor: 60000 }).valid).toBe(false);
    expect(validateEducationalParams("dice", { mode: "EXACT", stakeMinor: 1000, target: 9 }).valid).toBe(false);
    expect(validateEducationalParams("coinflip", { mode: "STANDARD", stakeMinor: 50, choice: "CARA" }).valid).toBe(false);
    expect(formatFcredMinor(1250)).toBe("12,50 FCRED");
  });
});
