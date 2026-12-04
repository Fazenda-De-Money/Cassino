import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  evaluateVerificationEvidence,
  parseSimulationReportReadOnly,
  type IndependentVerificationReport,
} from "../src/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

const reportRaw = fs.readFileSync(path.join(repoRoot, "contracts/fixtures/simulation-report.fixture.json"), "utf8");
const verifyRaw = fs.readFileSync(path.join(repoRoot, "contracts/fixtures/verification.fixture.json"), "utf8");

const reportParsed = parseSimulationReportReadOnly(reportRaw);
if (!reportParsed.ok) {
  throw reportParsed.error;
}
const verifyReport = JSON.parse(verifyRaw) as IndependentVerificationReport;

const cases = {
  verified: evaluateVerificationEvidence({
    modelId: "coinflip",
    specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    expectedSchemaVersion: "event-book-v1",
    report: verifyReport,
    hasSeedCommitment: true,
    hasRevealedSeedAfterRotation: true,
    hasRoundReceipt: true,
  }),
  partial: evaluateVerificationEvidence({
    modelId: "coinflip",
    report: verifyReport,
    hasSeedCommitment: true,
    hasRevealedSeedAfterRotation: false,
    hasRoundReceipt: true,
  }),
  incompatible: evaluateVerificationEvidence({
    modelId: "coinflip",
    specDigest: "0".repeat(64),
    expectedSchemaVersion: "event-book-v1",
    report: verifyReport,
  }),
  unavailable: evaluateVerificationEvidence({
    serviceUnavailable: true,
    report: null,
  }),
};

console.log(
  JSON.stringify(
    {
      demo: "05a1-studio-readonly-verification",
      experimentId: reportParsed.value.report.run_metadata.experiment_id,
      readOnly: reportParsed.value.readOnly,
      statisticalDisclaimer: reportParsed.value.statisticalDisclaimer,
      verificationMatrix: {
        verified: cases.verified.status,
        partial: cases.partial.status,
        incompatible: cases.incompatible.status,
        unavailable: cases.unavailable.status,
      },
      hashIntegrityDisclaimer: cases.verified.hashIntegrityDisclaimer,
    },
    null,
    2,
  ),
);
