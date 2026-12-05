import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ControlledClock,
  HASH_INTEGRITY_DISCLAIMER,
  ReferenceDOMSVGAdapter,
  ReferencePixiStubAdapter,
  VerificationStatus,
  createStagePresentationSession,
  createStudioReadOnlyClient,
  evaluateVerificationEvidence,
  parseSimulationReportReadOnly,
  validateRawOrParsedEventBook,
  type IndependentVerificationReport,
} from "../src/index.ts";
import { createNodeStructuralValidator } from "../src/node-ajv.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

function resolveAjvPath(): string | undefined {
  if (process.env["AJV2020_PATH"]) {
    return process.env["AJV2020_PATH"];
  }
  const sibling = path.resolve(repoRoot, "../core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js");
  return fs.existsSync(sibling) ? sibling : undefined;
}

async function advanceClock<T>(clock: ControlledClock, promise: Promise<T>): Promise<T> {
  let done = false;
  let result!: T;
  let err: unknown;
  let failed = false;
  void promise.then(
    (v) => {
      done = true;
      result = v;
    },
    (e: unknown) => {
      done = true;
      err = e;
      failed = true;
    },
  );
  for (let i = 0; i < 64 && !done; i++) {
    for (let t = 0; t < 8; t++) {
      await Promise.resolve();
    }
    if (!done) {
      clock.runAll();
    }
  }
  if (!done) {
    throw new Error("ControlledClock timeout no laboratório de integração");
  }
  if (failed) {
    throw err;
  }
  return result;
}

async function main(): Promise<void> {
  const ajvPath = resolveAjvPath();
  const validator = createNodeStructuralValidator(ajvPath ? { ajvPath } : {});
  const fixtureDirs = [
    path.join(repoRoot, "contracts/presentation-fixtures"),
    path.join(repoRoot, "contracts/projector-fixtures"),
    path.join(repoRoot, "consumer-lab/fixtures/positive"),
  ];

  // 1 & 2. Carregar EventBooks sintéticos e validar Camada A + B + integridade SHA-256
  const loadedFixtures: Array<{ file: string; modelId: string; sha256: string; raw: string }> = [];
  for (const dir of fixtureDirs) {
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith(".fixture.json")).sort()) {
      const fullPath = path.join(dir, name);
      const raw = fs.readFileSync(fullPath, "utf8");
      const checked = validateRawOrParsedEventBook(raw, validator);
      if (!checked.ok) {
        throw checked.error;
      }
      const sha256 = crypto.createHash("sha256").update(raw, "utf8").digest("hex");
      loadedFixtures.push({ file: name, modelId: checked.value.model.model_id, sha256, raw });
    }
  }

  // 3 & 4. Apresentar os 4 modelos predefinidos, testar replay, skip e cancelamento sem dinheiro real
  const clock = new ControlledClock();
  const pixi = new ReferencePixiStubAdapter();
  const svg = new ReferenceDOMSVGAdapter();
  const session = createStagePresentationSession({ structuralValidator: validator, adapter: pixi, fallbackAdapter: svg, clock });

  const onePerModel = ["coinflip", "dice", "roulette_eu", "slots_3x1"].map((mid) => {
    const found = loadedFixtures.find((f) => f.modelId === mid);
    if (!found) {
      throw new Error(`fixture ausente para modelo ${mid}`);
    }
    return found;
  });

  const presentedModels: Record<string, string> = {};
  for (const item of onePerModel) {
    const res = await advanceClock(clock, session.loadAndStart(item.raw));
    if (res.status !== "COMPLETED") {
      throw new Error(`apresentação ${item.file} falhou: ${res.status}`);
    }
    const rep = await advanceClock(clock, session.replay({ reducedMotion: true }));
    if (rep.status !== "COMPLETED") {
      throw new Error(`replay ${item.file} falhou: ${rep.status}`);
    }
    presentedModels[item.modelId] = session.getSnapshot().payoutBanner?.payoutDisplay ?? "";
  }

  // Cancelamento pré-revelação
  const cancelPromise = session.loadAndStart(onePerModel[1]!.raw);
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
  session.cancel("lab_cancel");
  const cancelRes = await advanceClock(clock, cancelPromise);
  await session.dispose();

  // 5. Consultar relatórios estatísticos (LIVE_READ_ONLY via loopback ou SYNTHETIC_FIXTURE explícito)
  const simUrl = process.env["SIM_REPORT_URL"]?.trim();
  let statsProvenance: "LIVE_READ_ONLY" | "SYNTHETIC_FIXTURE" = "SYNTHETIC_FIXTURE";
  let experimentId = "fixture-09b";

  if (simUrl) {
    const studio = createStudioReadOnlyClient({ baseUrl: simUrl });
    const modelsRes = await studio.listModels();
    if (!modelsRes.ok) {
      throw modelsRes.error;
    }
    const simExpId = process.env["SIM_EXPERIMENT_ID"]?.trim() || "exp-07b-local-seed";
    const expRes = await studio.getSimulation(simExpId);
    if (!expRes.ok) {
      throw expRes.error;
    }
    statsProvenance = "LIVE_READ_ONLY";
    experimentId = expRes.value.report.run_metadata.experiment_id;
  }
  if (statsProvenance === "SYNTHETIC_FIXTURE") {
    const fallbackReport = parseSimulationReportReadOnly(
      fs.readFileSync(path.join(repoRoot, "contracts/fixtures/simulation-report.fixture.json"), "utf8"),
    );
    if (!fallbackReport.ok) {
      throw fallbackReport.error;
    }
    experimentId = fallbackReport.value.report.run_metadata.experiment_id;
  }

  // 6. Verificar integridade de envelopes + verificação independente (hash != certificação do RNG)
  const verifyReport = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "contracts/fixtures/verification.fixture.json"), "utf8"),
  ) as IndependentVerificationReport;
  const verifiedAssessment = evaluateVerificationEvidence({
    modelId: "coinflip",
    specDigest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    expectedSchemaVersion: "event-book-v1",
    report: verifyReport,
    hasSeedCommitment: true,
    hasRevealedSeedAfterRotation: true,
    hasRoundReceipt: true,
  });

  // 7. Simular falha de disponibilidade (UNAVAILABLE fail-closed em loopback morto)
  const downUrl = process.env["UNAVAILABLE_SIM_URL"]?.trim() || "http://127.0.0.1:18199";
  const downClient = createStudioReadOnlyClient({ baseUrl: downUrl });
  const downList = await downClient.listModels();
  const downAssessment = evaluateVerificationEvidence({ serviceUnavailable: !downList.ok, report: null });
  if (downAssessment.status !== VerificationStatus.UNAVAILABLE || downAssessment.canShowVerifiedBadge) {
    throw new Error("falha simulada de disponibilidade deve resultar em UNAVAILABLE fail-closed");
  }

  console.log(
    JSON.stringify(
      {
        lab: "07b-integration-laboratory",
        local_only: true,
        real_money_enabled: false,
        betting_endpoints_present: false,
        fixtures_validated: loadedFixtures.length,
        presented_models: presentedModels,
        cancel_status: cancelRes.status,
        stats_provenance: statsProvenance,
        experiment_id: experimentId,
        verification_status: verifiedAssessment.status,
        hash_disclaimer: HASH_INTEGRITY_DISCLAIMER,
        simulated_outage_status: downAssessment.status,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
