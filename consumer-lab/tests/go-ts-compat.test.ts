import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  MAX_JS_SAFE_INT,
  formatFcredMinor,
  validateRawOrParsedEventBook,
} from "../src/index.ts";
import {
  REPO_ROOT,
  getTestValidator,
  listFixtureFiles,
  readFixtureText,
} from "./test-env.ts";

const validator = getTestValidator();

describe("Compatibilidade Go <-> TypeScript e Pureza Estática do Consumidor", () => {
  it("mantém paridade 1:1 com todas as fixtures geradas pelo projetor Go (05A) e congeladas (03B.2)", () => {
    const goProjectorFixtures = listFixtureFiles("contracts/projector-fixtures", ".fixture.json");
    const frozenFixtures = listFixtureFiles("contracts/presentation-fixtures", ".fixture.json");
    const goRejected = listFixtureFiles("contracts/projector-fixtures/rejected", ".rejected.json");

    assert.equal(goProjectorFixtures.length, 7);
    assert.equal(frozenFixtures.length, 8);
    assert.equal(goRejected.length, 8);

    for (const file of [...frozenFixtures, ...goProjectorFixtures]) {
      const res = validateRawOrParsedEventBook(readFixtureText(file), validator);
      assert.equal(res.ok, true, `divergencia Go->TS positiva em ${path.basename(file)}`);
    }

    for (const file of goRejected) {
      const res = validateRawOrParsedEventBook(readFixtureText(file), validator);
      assert.equal(res.ok, false, `divergencia Go->TS negativa em ${path.basename(file)}`);
    }
  });

  it("formata FCRED minor units com BigInt exato até Number.MAX_SAFE_INTEGER sem perda de precisão", () => {
    assert.equal(formatFcredMinor(100), "1.00 FCRED");
    assert.equal(formatFcredMinor(1960), "19.60 FCRED");
    assert.equal(formatFcredMinor(MAX_JS_SAFE_INT), "90071992547409.91 FCRED");
  });

  it("garante zero RNG, zero SDKs financeiros reais e zero paths pessoais em consumer-lab/src", () => {
    const srcDir = path.join(REPO_ROOT, "consumer-lab/src");
    const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".ts")).sort();
    assert.ok(files.length >= 10);

    const forbiddenPatterns: readonly RegExp[] = [
      /\bMath\.random\b/,
      /\brandomBytes\b/,
      /\brandomInt\b/,
      /\brandomUUID\b/,
      /\bgetRandomValues\b/,
      /["'](stripe|mercadopago|braintree|pagarme)["']/,
      /\/home\/|\/Users\//,
    ];

    for (const file of files) {
      const content = fs.readFileSync(path.join(srcDir, file), "utf8");
      for (const pat of forbiddenPatterns) {
        assert.equal(pat.test(content), false, `${file} violou regra de pureza (${pat.source})`);
      }
    }
  });
});
