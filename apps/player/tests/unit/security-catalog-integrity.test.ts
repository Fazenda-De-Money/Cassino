import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET } from "@/app/api/catalog/integrity/route";
import { updateGameRiskConfig } from "@/lib/server/admin-risk-store";
import { getCatalogIntegrityManifest } from "@/lib/server/catalog-integrity";

describe("Integridade somente-leitura do catálogo e imutabilidade de risco (AUDIT-A-HIGH-009)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("expõe manifesto determinístico SHA-256 com proveniência, versão e status Crash isolado e PGSoft ativo", () => {
    const first = getCatalogIntegrityManifest();
    const second = getCatalogIntegrityManifest();
    expect(first.catalog_version).toBe("V1_FROZEN");
    expect(first.real_money_active).toBe(false);
    expect(first.per_user_manipulation_allowed).toBe(false);
    expect(first.crash_arcade_status).toBe("ISOLATED_410");
    expect(first.pgsoft_h5_status).toBe("ACTIVE_EXTERNAL_H5");
    expect(first.models_count).toBe(6);
    expect(first.manifest_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(first.manifest_sha256).toBe(second.manifest_sha256);
  });

  it("bloqueia mutação de configuração de risco fora de NODE_ENV=test e protege /api/catalog/integrity sem sessão", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => updateGameRiskConfig("dice", { maxStakeMinor: 5000 })).toThrow(/RISK_CONFIG_IMMUTABLE/);

    const res = await GET(new NextRequest("http://127.0.0.1:3002/api/catalog/integrity"));
    expect(res.status).toBeGreaterThanOrEqual(401);
  });
});
