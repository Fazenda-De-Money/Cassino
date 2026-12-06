import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

import {
  ConsumerErrorCode,
  validateEventBookSemantics,
  type EventBook,
} from "../src/index.ts";
import { loadJsonCopy } from "./test-env.ts";

describe("Plinko e Limbo — paridade semântica e rejeição fail-closed", () => {
  it("rejeita bucket divergente do path R-count no Plinko", () => {
    const obj = loadJsonCopy(path.join("consumer-lab/fixtures/positive/plinko-medium-win.fixture.json")) as unknown as {
      ops: Array<{ payload?: { bucket?: number } }>;
    };
    obj.ops[2]!.payload!.bucket = 3;
    const res = validateEventBookSemantics(obj as unknown as EventBook);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, ConsumerErrorCode.OUTCOME_DIVERGENCE);
    }
  });

  it("rejeita result_x100 divergente de floor(960000/(roll+1)) no Limbo", () => {
    const obj = loadJsonCopy(path.join("consumer-lab/fixtures/positive/limbo-target4x-win.fixture.json")) as unknown as {
      ops: Array<{ payload?: { result_x100?: number } }>;
    };
    obj.ops[2]!.payload!.result_x100 = 800;
    const res = validateEventBookSemantics(obj as unknown as EventBook);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, ConsumerErrorCode.OUTCOME_DIVERGENCE);
    }
  });
});
