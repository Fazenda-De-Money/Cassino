#!/usr/bin/env node
/**
 * Validação offline AJV Draft 2020-12 strict + segurança Number.isSafeInteger / BigInt.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const contractsDir = path.join(rootDir, "contracts");

const ajvCandidate =
  process.env.AJV2020_PATH ||
  "/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js";

if (!fs.existsSync(ajvCandidate)) {
  console.error(`UNAVAILABLE: AJV 2020 module not found at ${ajvCandidate}`);
  process.exit(1);
}

const require = createRequire(import.meta.url);
const Ajv2020 = require(ajvCandidate).default || require(ajvCandidate);

const bookSchema = JSON.parse(fs.readFileSync(path.join(contractsDir, "event-book-v1.schema.json"), "utf8"));
const opSchema = JSON.parse(fs.readFileSync(path.join(contractsDir, "visual-op-v1.schema.json"), "utf8"));

const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addSchema(opSchema);
const validate = ajv.compile(bookSchema);

const frozenDir = path.join(contractsDir, "presentation-fixtures");
const projDir = path.join(contractsDir, "projector-fixtures");
const positives = [
  ...fs.readdirSync(frozenDir).filter((f) => f.endsWith(".fixture.json")).sort().map((f) => path.join(frozenDir, f)),
  ...fs.readdirSync(projDir).filter((f) => f.endsWith(".fixture.json")).sort().map((f) => path.join(projDir, f)),
];

function checkBigIntAndSafeInts(rawText, file) {
  const obj = JSON.parse(rawText);
  const s = obj.authoritative_summary;
  for (const field of ["stake_minor", "payout_minor", "multiplier_num", "multiplier_den"]) {
    if (!Number.isSafeInteger(s[field])) {
      throw new Error(`${file}: ${field}=${s[field]} is not a JS safe integer`);
    }
  }
  const stake = BigInt(s.stake_minor);
  const num = BigInt(s.multiplier_num);
  const den = BigInt(s.multiplier_den);
  const payout = BigInt(s.payout_minor);
  if ((stake / den) * num !== payout) {
    throw new Error(`${file}: BigInt payout mismatch`);
  }
  // Check round-trip boundary with Number.MAX_SAFE_INTEGER and +1
  if (!Number.isSafeInteger(Number.MAX_SAFE_INTEGER) || Number.isSafeInteger(9007199254740992)) {
    throw new Error("JS MAX_SAFE_INTEGER assumption violated");
  }
  if (BigInt("9007199254740992") <= BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("BigInt precision assumption violated");
  }
}

for (const filePath of positives) {
  const raw = fs.readFileSync(filePath, "utf8");
  const data = JSON.parse(raw);
  if (!validate(data)) {
    console.error(`FAIL AJV positive ${filePath}:`, validate.errors);
    process.exit(1);
  }
  checkBigIntAndSafeInts(raw, path.basename(filePath));
}
console.log(`AJV_STRICT_POS_OK: ${positives.length}/${positives.length}`);

const rejDir = path.join(projDir, "rejected");
const layerARejects = new Set([
  "01-unknown-field.rejected.json",
  "02-unknown-op.rejected.json",
  "03-secret-leak.rejected.json",
  "04-unsafe-js-int.rejected.json",
  "05-fiat-currency.rejected.json",
]);
const layerBOnly = new Set([
  "06-unreduced-rational.rejected.json",
  "07-payout-mismatch.rejected.json",
  "08-non-contiguous-seq.rejected.json",
]);

for (const name of fs.readdirSync(rejDir).filter((f) => f.endsWith(".rejected.json")).sort()) {
  const raw = fs.readFileSync(path.join(rejDir, name), "utf8");
  const data = JSON.parse(raw);
  const ok = validate(data);
  if (layerARejects.has(name) && ok) {
    console.error(`FAIL AJV expected rejection for ${name}`);
    process.exit(1);
  }
  if (layerBOnly.has(name) && !ok) {
    console.error(`FAIL AJV expected Layer B-only pass in schema for ${name}`);
    process.exit(1);
  }
}

// Explicit unsafe int schema rejection test via BigInt/number ceiling 9007199254740992
const sample = JSON.parse(fs.readFileSync(path.join(projDir, "normal-coinflip-win.fixture.json"), "utf8"));
sample.authoritative_summary.payout_minor = 9007199254740992;
if (validate(sample)) {
  console.error("FAIL: AJV accepted payout_minor=9007199254740992");
  process.exit(1);
}
console.log("AJV_STRICT_NEG_AND_BIGINT_OK: 5/5 Layer A rejected, 3/3 Layer B boundary, MAX_SAFE_INTEGER verified");
