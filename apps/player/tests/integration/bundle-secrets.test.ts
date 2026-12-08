import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectChunkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectChunkFiles(full));
    else if (entry.isFile() && entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

describe("Client Bundle Security & Secrets Hygiene", () => {
  it("não contém chaves HS256, tokens privados, service_role ou segredos no .next/static", () => {
    const chunksDir = path.resolve(process.cwd(), ".next", "static", "chunks");
    const files = collectChunkFiles(chunksDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenPatterns = [
      /CORE_ZERO_TOKEN_SECRET/,
      /FINANCIAL_CORE_TOKEN_SECRET/,
      /FINANCIAL_CORE_ADMIN_API_KEY/,
      /FINANCIAL_CORE_CLIENT_API_KEY/,
      /GAME_ENGINE_TOKEN_SECRET/,
      /IGC_JWT_SECRET/,
      /IGC_LAB_DEFAULT_PASSWORD/,
      /service_role/,
      /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD)/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const rx of forbiddenPatterns) {
        expect(content, `Segredo ou token proibido em ${path.basename(file)}`).not.toMatch(rx);
      }
    }
  });
});
