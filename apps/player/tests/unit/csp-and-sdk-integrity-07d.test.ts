import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EUROPEAN_ROULETTE_WHEEL_ORDER } from "@/lib/renderer/types";

const PLAYER_ROOT = process.cwd();

function collectFiles(dir: string, exts: readonly string[]): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => full.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("Integridade CSP P0, SDK 0.2.0 e invariantes de domínio (07D)", () => {
  it("garante next.config.ts sem 'unsafe-eval' e zero eval/Function no T4 e em pixi.js/unsafe-eval", () => {
    const nextConfig = readFileSync(path.join(PLAYER_ROOT, "next.config.ts"), "utf8");
    // 'unsafe-eval' só é aceito no script-src do dev server (react-refresh); produção segue sem.
    const configCode = nextConfig
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n");
    expect(configCode.split("unsafe-eval")).toHaveLength(2);
    expect(configCode).toMatch(
      /NODE_ENV === "development"\s*\? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"\s*: "script-src 'self' 'unsafe-inline'"/,
    );

    const t4Files = [
      ...collectFiles(path.join(PLAYER_ROOT, "src/lib/presentation"), [".ts", ".tsx"]),
      ...collectFiles(path.join(PLAYER_ROOT, "src/components/presentation-05d"), [".ts", ".tsx"]),
      ...collectFiles(path.join(PLAYER_ROOT, "src/lib/motion"), [".ts", ".tsx"]),
    ];
    expect(t4Files.length).toBeGreaterThanOrEqual(15);

    const forbidden = /\b(?:eval\s*\(|new\s+Function\b|Math\.random\s*\(|dangerouslySetInnerHTML|\.innerHTML\s*=)/;
    for (const file of t4Files) {
      const codeOnly = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(forbidden.test(codeOnly), `Padrão proibido detectado em ${file}`).toBe(false);
    }

    const pixiPolyfillFiles = collectFiles(
      path.join(PLAYER_ROOT, "node_modules/pixi.js/lib/unsafe-eval"),
      [".mjs", ".js"],
    );
    expect(pixiPolyfillFiles.length).toBeGreaterThanOrEqual(5);
    for (const file of pixiPolyfillFiles) {
      const src = readFileSync(file, "utf8");
      expect(/\beval\s*\(|\bnew\s+Function\b/.test(src), `eval/Function no polyfill ${file}`).toBe(false);
    }
  });

  it("valida SHA-256 oficial do tarball @core-zero/consumer-lab@0.2.0 e ausência de controlador duplicado", () => {
    const tgzPath = path.join(PLAYER_ROOT, "vendor/core-zero-consumer-lab-0.2.0.tgz");
    expect(existsSync(tgzPath)).toBe(true);
    const sha = createHash("sha256").update(readFileSync(tgzPath)).digest("hex");
    expect(sha).toBe("237eb2c6f3a0f4f8bdf3ea40b5bfffe5de23630067d1d74ef6c2fa4047ed860a");

    const dupRuntime = path.join(PLAYER_ROOT, "src/lib/presentation/sdk-bridge/presentation-runtime.ts");
    expect(existsSync(dupRuntime)).toBe(false);
  });

  it("confirma a sequência física oficial de 37 casas da Roleta Europeia", () => {
    const official = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
      5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
    ];
    expect(Array.from(EUROPEAN_ROULETTE_WHEEL_ORDER)).toEqual(official);
    expect(new Set(EUROPEAN_ROULETTE_WHEEL_ORDER).size).toBe(37);
  });
});
