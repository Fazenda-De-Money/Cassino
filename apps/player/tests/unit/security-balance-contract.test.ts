import { describe, expect, it } from "vitest";
import {
  CanonicalBalanceReadSchema,
  assertAuthoritativeBalanceSource,
  assertBalanceOwner,
} from "@/lib/contracts/balance-read-contract";

describe("Contrato Canônico de Leitura de Saldo Sintético (AUDIT-A-HIGH-008)", () => {
  it("aceita payload OK autoritativo do Financial Core PG e valida posse do ator", () => {
    const parsed = CanonicalBalanceReadSchema.parse({
      state: "OK",
      source: "FINANCIAL_CORE_PG",
      authoritative: true,
      syntheticOnly: true,
      realMoneyActive: false,
      currency: "FCRED",
      ownerId: "usr_alpha_1",
      availableMinor: 1000,
      reservedMinor: 200,
      errorCode: null,
      checkedAt: "2026-12-09T17:00:00.000Z",
    });

    expect(() => assertAuthoritativeBalanceSource(parsed)).not.toThrow();
    expect(() => assertBalanceOwner(parsed, "usr_alpha_1")).not.toThrow();
    expect(() => assertBalanceOwner(parsed, "usr_beta_2")).toThrow(/OWNER_MISMATCH/);
  });

  it("rejeita fonte client-side sessionStorage como autoridade contábil e suporta estados LOADING/UNAVAILABLE/ERROR", () => {
    const clientDemo = CanonicalBalanceReadSchema.parse({
      state: "OK",
      source: "DEMO_CLIENT_UNTRUSTED",
      authoritative: true,
      syntheticOnly: true,
      realMoneyActive: false,
      currency: "FCRED",
      ownerId: "browser-demo",
      availableMinor: 999999,
      reservedMinor: 0,
      checkedAt: "2026-12-09T17:00:00.000Z",
    });
    expect(() => assertAuthoritativeBalanceSource(clientDemo)).toThrow(/CLIENT_UNTRUSTED_FORBIDDEN/);

    for (const state of ["LOADING", "UNAVAILABLE", "ERROR"] as const) {
      const degraded = CanonicalBalanceReadSchema.parse({
        state,
        source: "FINANCIAL_CORE_PG",
        authoritative: false,
        syntheticOnly: true,
        realMoneyActive: false,
        currency: "FCRED",
        ownerId: null,
        availableMinor: null,
        reservedMinor: null,
        errorCode: state === "ERROR" ? "UPSTREAM_503" : null,
        checkedAt: "2026-12-09T17:00:00.000Z",
      });
      expect(() => assertAuthoritativeBalanceSource(degraded)).toThrow(/NOT_AUTHORITATIVE/);
    }
  });
});
