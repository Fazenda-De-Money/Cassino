import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("Isolamento Administrativo do Player (AUDIT-A-CRIT-005)", () => {
  it("garante que rotas /admin e /api/admin/risk não existem em apps/player", () => {
    const appDir = path.resolve(process.cwd(), "src/app");
    expect(existsSync(path.join(appDir, "admin/page.tsx"))).toBe(false);
    expect(existsSync(path.join(appDir, "api/admin/risk/route.ts"))).toBe(false);
  });

  it("garante ausência de PIN administrativo ou referências a /api/admin no código do player", () => {
    const files = collectSourceFiles(path.resolve(process.cwd(), "src"));
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(content).not.toContain("COREZERO-ADMIN");
      expect(content).not.toContain("CORE_ZERO_ADMIN_PIN");
      expect(content).not.toContain("/api/admin/risk");
      expect(content).not.toContain("defaultLocalPinHint");
    }
  });
});
