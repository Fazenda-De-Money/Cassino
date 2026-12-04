import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { REPO_ROOT } from "./test-env.ts";

describe("Compatibilidade Browser-Safe do Consumer SDK", () => {
  it("mantém zero builtins node:*, process, Buffer ou require() no grafo de entrada do navegador", () => {
    const srcDir = path.join(REPO_ROOT, "consumer-lab/src");
    const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".ts")).sort();
    const browserFiles = files.filter((f) => f !== "node-ajv.ts");
    assert.ok(browserFiles.includes("index.ts"));
    assert.ok(browserFiles.includes("stage-bridge.ts"));

    const forbiddenInBrowser: readonly RegExp[] = [
      /from\s+["']node:/,
      /import\s+["']node:/,
      /\brequire\s*\(/,
      /\bprocess\./,
      /\bBuffer\b/,
      /createRequire/,
    ];

    for (const file of browserFiles) {
      const content = fs.readFileSync(path.join(srcDir, file), "utf8");
      for (const pat of forbiddenInBrowser) {
        assert.equal(
          pat.test(content),
          false,
          `modulo browser-safe ${file} violou fronteira Node (${pat.source})`,
        );
      }
    }

    // Confirma que index.ts não re-exporta node-ajv.ts
    const indexContent = fs.readFileSync(path.join(srcDir, "index.ts"), "utf8");
    assert.equal(indexContent.includes("node-ajv"), false);
  });
});
