import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

import {
  ConsumerErrorCode,
  MAX_JS_SAFE_INT,
  parseRawEventBookJSON,
  validateEventBookSemantics,
  validateRawOrParsedEventBook,
  type EventBook,
} from "../src/index.ts";
import {
  getTestValidator,
  listFixtureFiles,
  loadJsonCopy,
  readFixtureText,
} from "./test-env.ts";

const validator = getTestValidator();

describe("Validação Estrutural (AJV Draft 2020-12 strict) e Semântica (Camada B)", () => {
  it("valida todas as 19 fixtures positivas (8 congeladas + 7 projetor + 4 consumer) sem mutar entrada", () => {
    const positives = [
      ...listFixtureFiles("contracts/presentation-fixtures", ".fixture.json"),
      ...listFixtureFiles("contracts/projector-fixtures", ".fixture.json"),
      ...listFixtureFiles("consumer-lab/fixtures/positive", ".fixture.json"),
    ];
    assert.equal(positives.length, 19);

    for (const file of positives) {
      const raw = readFixtureText(file);
      const resRaw = validateRawOrParsedEventBook(raw, validator);
      assert.equal(resRaw.ok, true, `falha ao validar texto bruto de ${path.basename(file)}`);

      const obj = loadJsonCopy(file);
      const snapshotBefore = JSON.stringify(obj);
      const resObj = validateRawOrParsedEventBook(obj, validator);
      assert.equal(resObj.ok, true, `falha ao validar objeto de ${path.basename(file)}`);
      assert.equal(JSON.stringify(obj), snapshotBefore, "entrada do caller foi mutada");
      if (resObj.ok) {
        assert.equal(Object.isFrozen(resObj.value), true);
        assert.equal(Object.isFrozen(resObj.value.authoritative_summary), true);
      }
    }
  });

  it("rejeita todas as 10 fixtures negativas do consumidor e 8 do projetor com código tipado", () => {
    const consumerNegatives = listFixtureFiles("consumer-lab/fixtures/negative", ".rejected.json");
    assert.equal(consumerNegatives.length, 10);

    const expectedByFile: Record<string, readonly string[]> = {
      "01-duplicate-op.rejected.json": [ConsumerErrorCode.DUPLICATE_OP, ConsumerErrorCode.SEQUENCE_ERROR],
      "02-bad-sequence.rejected.json": [ConsumerErrorCode.SEQUENCE_ERROR],
      "03-incomplete-eventbook.rejected.json": [ConsumerErrorCode.INCOMPLETE_BOOK],
      "04-unknown-field.rejected.json": [ConsumerErrorCode.UNKNOWN_FIELD],
      "05-incompatible-version.rejected.json": [ConsumerErrorCode.INCOMPATIBLE_VERSION],
      "06-digest-mismatch.rejected.json": [ConsumerErrorCode.SPEC_DIGEST_MISMATCH],
      "07-divergent-outcome.rejected.json": [ConsumerErrorCode.OUTCOME_DIVERGENCE],
      "08-numeric-limit-overflow.rejected.json": [ConsumerErrorCode.NUMERIC_SAFETY],
      "09-secret-leak.rejected.json": [ConsumerErrorCode.SECRET_LEAK],
      "10-duplicate-json-key.rejected.json": [ConsumerErrorCode.DUPLICATE_KEY],
    };

    for (const file of consumerNegatives) {
      const base = path.basename(file);
      const res = validateRawOrParsedEventBook(readFixtureText(file), validator);
      assert.equal(res.ok, false, `fixture negativa deveria falhar: ${base}`);
      if (!res.ok) {
        const expected = expectedByFile[base];
        assert.ok(expected, `mapeamento ausente para ${base}`);
        assert.equal(expected.includes(res.error.code), true, `${base}: codigo inesperado ${res.error.code}`);
      }
    }

    const projectorNegatives = listFixtureFiles("contracts/projector-fixtures/rejected", ".rejected.json");
    assert.equal(projectorNegatives.length, 8);
    for (const file of projectorNegatives) {
      const res = validateRawOrParsedEventBook(readFixtureText(file), validator);
      assert.equal(res.ok, false, `fixture negativa do projetor deveria falhar: ${path.basename(file)}`);
    }
  });

  it("aplica segurança numérica JS (MAX_SAFE_INTEGER vs +1), BigInt exato e rejeita float/null/proto", () => {
    assert.equal(Number.isSafeInteger(MAX_JS_SAFE_INT), true);
    assert.equal(Number.isSafeInteger(MAX_JS_SAFE_INT + 1), false);

    const baseRaw = readFixtureText(path.join("consumer-lab/fixtures/positive/coinflip-coroa-loss-svg.fixture.json"));
    const withFloat = baseRaw.replace('"stake_minor": 1000', '"stake_minor": 1000.5');
    const floatRes = parseRawEventBookJSON(withFloat);
    assert.equal(floatRes.ok, false);
    if (!floatRes.ok) {
      assert.equal(floatRes.error.code, ConsumerErrorCode.NUMERIC_SAFETY);
    }

    const withNull = baseRaw.replace('"choice": "CARA"', '"choice": null');
    const nullRes = parseRawEventBookJSON(withNull);
    assert.equal(nullRes.ok, false);

    const withProto = baseRaw.replace('"book_id":', '"__proto__": {}, "book_id":');
    const protoRes = parseRawEventBookJSON(withProto);
    assert.equal(protoRes.ok, false);
    if (!protoRes.ok) {
      assert.equal(protoRes.error.code, ConsumerErrorCode.SECRET_LEAK);
    }

    // Validação direta Camada B para paytable divergente em objeto
    const obj = loadJsonCopy(path.join("consumer-lab/fixtures/positive/roulette-straight-win-normal.fixture.json")) as unknown as {
      authoritative_summary: { payout_minor: number };
    };
    obj.authoritative_summary.payout_minor = 35999;
    const semRes = validateEventBookSemantics(obj as unknown as EventBook);
    assert.equal(semRes.ok, false);
    if (!semRes.ok) {
      assert.equal(semRes.error.code, ConsumerErrorCode.PAYOUT_MISMATCH);
    }
  });
});
