import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";

describe("Isolamento de previews técnicos e headers de hardening no Player", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.DESIGN_LAB;
  });

  it("desativa X-Powered-By e oculta /design-lab, /mobile-shell-preview, /auth-preview, /storybook e /diagnostics em produção", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);

    vi.stubEnv("NODE_ENV", "production");
    delete process.env.DESIGN_LAB;

    const rw = (await nextConfig.rewrites?.()) as { beforeFiles: Array<{ source: string; destination: string }> };
    const blockedSources = new Set(rw.beforeFiles.map((r) => r.source));
    for (const prefix of ["/design-lab", "/mobile-shell-preview", "/auth-preview", "/storybook", "/diagnostics"]) {
      expect(blockedSources.has(prefix)).toBe(true);
      expect(blockedSources.has(`${prefix}/:path*`)).toBe(true);
    }

    vi.stubEnv("DESIGN_LAB", "1");
    const rwLab = (await nextConfig.rewrites?.()) as { beforeFiles: Array<{ source: string; destination: string }> };
    expect(rwLab.beforeFiles).toHaveLength(0);
  });
});
