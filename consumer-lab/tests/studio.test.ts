import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

import {
  ConsumerError,
  ConsumerErrorCode,
  HASH_INTEGRITY_DISCLAIMER,
  STATISTICAL_CONVERGENCE_DISCLAIMER,
  VerificationStatus,
  assertLoopbackStudioUrl,
  createStudioReadOnlyClient,
  evaluateVerificationEvidence,
  parseSimulationReportReadOnly,
  type IndependentVerificationReport,
} from "../src/index.ts";
import { readFixtureText } from "./test-env.ts";

describe("Contrato Somente-Leitura do Estúdio e Verificação Independente (Seção 12)", () => {
  const validVerify = JSON.parse(
    readFixtureText(path.join("contracts/fixtures/verification.fixture.json")),
  ) as IndependentVerificationReport;

  it("distingue claramente VERIFIED, PARTIAL, INCOMPATIBLE e UNAVAILABLE (fail-closed sem evidências)", () => {
    const verified = evaluateVerificationEvidence({
      modelId: "coinflip",
      specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      expectedSchemaVersion: "event-book-v1",
      report: validVerify,
      hasSeedCommitment: true,
      hasRevealedSeedAfterRotation: true,
      hasRoundReceipt: true,
    });
    assert.equal(verified.status, VerificationStatus.VERIFIED);
    assert.equal(verified.canShowVerifiedBadge, true);
    assert.equal(verified.hashIntegrityDisclaimer, HASH_INTEGRITY_DISCLAIMER);

    const partial = evaluateVerificationEvidence({
      modelId: "coinflip",
      specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      report: validVerify,
      hasSeedCommitment: true,
      hasRevealedSeedAfterRotation: false,
      hasRoundReceipt: true,
    });
    assert.equal(partial.status, VerificationStatus.PARTIAL);
    assert.equal(partial.canShowVerifiedBadge, false);
    assert.deepEqual(partial.missingEvidence, ["revealed_server_seed_after_rotation"]);

    const incompatible = evaluateVerificationEvidence({
      modelId: "coinflip",
      specDigest: "0".repeat(64),
      report: validVerify,
    });
    assert.equal(incompatible.status, VerificationStatus.INCOMPATIBLE);
    assert.equal(incompatible.canShowVerifiedBadge, false);

    const unavailable = evaluateVerificationEvidence({
      serviceUnavailable: true,
      report: null,
    });
    assert.equal(unavailable.status, VerificationStatus.UNAVAILABLE);
    assert.equal(unavailable.canShowVerifiedBadge, false);

    // Fail-closed quando evidências são omitidas (undefined) -> PARTIAL, nunca VERIFIED
    const omittedEvidence = evaluateVerificationEvidence({
      modelId: "coinflip",
      report: validVerify,
    });
    assert.equal(omittedEvidence.status, VerificationStatus.PARTIAL);
    assert.equal(omittedEvidence.canShowVerifiedBadge, false);
    assert.deepEqual(omittedEvidence.missingEvidence, [
      "model_spec_digest",
      "seed_commitment",
      "revealed_server_seed_after_rotation",
      "round_receipt",
    ]);

    // Mismatch em draws_match ou payout_match classifica como INCOMPATIBLE
    const mismatchDraws = evaluateVerificationEvidence({
      modelId: "coinflip",
      specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
      report: { ...validVerify, valid: false, payout_match: false, draws_match: false },
      hasSeedCommitment: true,
      hasRevealedSeedAfterRotation: true,
      hasRoundReceipt: true,
    });
    assert.equal(mismatchDraws.status, VerificationStatus.INCOMPATIBLE);
    assert.equal(mismatchDraws.canShowVerifiedBadge, false);
  });

  it("carrega simulation-report.fixture.json read-only, inclui disclaimer e rejeita segredos", () => {
    const raw = readFixtureText(path.join("contracts/fixtures/simulation-report.fixture.json"));
    const parsed = parseSimulationReportReadOnly(raw);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.value.readOnly, true);
      assert.equal(parsed.value.statisticalDisclaimer, STATISTICAL_CONVERGENCE_DISCLAIMER);
      assert.equal(Object.isFrozen(parsed.value), true);
    }

    const poisoned = JSON.parse(raw) as Record<string, unknown>;
    poisoned["server_seed_hex"] = "ab".repeat(32);
    const rejected = parseSimulationReportReadOnly(poisoned);
    assert.equal(rejected.ok, false);
    if (!rejected.ok) {
      assert.equal(rejected.error.code, ConsumerErrorCode.SECRET_LEAK);
    }
  });

  it("restringe URL do simservice a loopback e lê catálogo via cliente read-only mockado", async () => {
    assert.throws(
      () => assertLoopbackStudioUrl("https://evil.example.com:8081"),
      (err: unknown) => err instanceof ConsumerError && err.code === ConsumerErrorCode.SECRET_LEAK,
    );
    assert.equal(assertLoopbackStudioUrl("http://127.0.0.1:8083").hostname, "127.0.0.1");

    const mockFetch: typeof fetch = async () =>
      new Response(readFixtureText(path.join("contracts/fixtures/simulation-report.fixture.json")), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const client = createStudioReadOnlyClient({ baseUrl: "http://127.0.0.1:8083", fetchImpl: mockFetch });
    const simRes = await client.getSimulation("fixture-09b");
    assert.equal(simRes.ok, true);
  });
});
