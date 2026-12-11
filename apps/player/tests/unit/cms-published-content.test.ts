import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublishedContent, mapSnapshot } from "@/lib/server/cms";

const A = (c: string) => `cma_${c.repeat(32)}`;
const snap = (items: unknown[], assets: Record<string, { width: number; height: number }[]> = {}) => ({ contractVersion: 1, generatedAt: "x", etag: "e", nextChange: null, items, assets });
const banner = (payload: Record<string, unknown>) => ({ id: "cmi_1", type: "banner", version: 2, position: 0, payload });
const okBanner = { headline: "Novidades do catálogo", text: "Conheça os guardiões.", alt: "Arte do catálogo", desktopAssetId: A("a"), mobileAssetId: A("b"), ctaLabel: "Ver catálogo", ctaHref: "/catalog" };
const assets = { [A("a")]: [{ width: 1280, height: 372 }, { width: 1920, height: 558 }], [A("b")]: [{ width: 390, height: 274 }, { width: 768, height: 540 }] };

describe("conteúdo publicado no Player", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("mapeia banner para URLs same-origin do proxy, nunca do Backoffice", () => {
    const out = mapSnapshot(snap([banner(okBanner)], assets));
    expect(out.source).toBe("cms");
    expect(out.banners[0]).toMatchObject({ headline: "Novidades do catálogo", desktop: `/api/cms/asset/${A("a")}?w=1280`, cta: { label: "Ver catálogo", href: "/catalog" } });
    expect(out.banners[0].mobileSrcSet).toContain("390w");
    expect(JSON.stringify(out)).not.toMatch(/:\/\/|localhost|:\d{4}/);
  });

  it("descarta marcação, link externo e imagem sem variante (defesa em profundidade)", () => {
    const out = mapSnapshot(snap([
      banner({ ...okBanner, headline: "<script>alert(1)</script>" }),
      banner({ ...okBanner, ctaHref: "https://exemplo.com" }),
      banner({ ...okBanner, ctaHref: "//exemplo.com" }),
      banner({ ...okBanner, desktopAssetId: A("c") }),
    ], assets));
    expect(out.banners).toHaveLength(0);
  });

  it("rejeita contrato desconhecido", () => {
    expect(() => mapSnapshot({ contractVersion: 2, items: [], assets: {} })).toThrow();
  });

  it("cai no fallback quando o CMS está fora ou sem segredo interno", async () => {
    vi.stubEnv("PAM_INTERNAL_BFF_SECRET", "s".repeat(40));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    const fallbackErr = await getPublishedContent();
    expect(fallbackErr.source).toBe("fallback");
    expect(fallbackErr.brand).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x", { status: 503 })));
    const fallback503 = await getPublishedContent();
    expect(fallback503.source).toBe("fallback");
    expect(fallback503.brand).toBeNull();
    vi.stubEnv("PAM_INTERNAL_BFF_SECRET", "");
    expect((await getPublishedContent()).banners).toEqual([]);
  });

  it("mapeia categorias, capas autorizadas (com licença) e identidade aprovada, rejeitando bloqueios e marcas externas", () => {
    const coverAssets = {
      ...assets,
      [A("d")]: [{ width: 480, height: 600 }, { width: 768, height: 960 }],
    };
    const out = mapSnapshot(
      snap(
        [
          { id: "c1", type: "category", version: 1, position: 0, payload: { key: "destaques", label: "Curadoria Editorial", description: "Seleção de demonstrações." } },
          { id: "c2", type: "category", version: 1, position: 1, payload: { key: "slots", label: "Bônus grátis!", description: "Proibido" } },
          { id: "v1", type: "cover", version: 1, position: 0, payload: { demoRoute: "/demos/obsidian-bull", assetId: A("d"), alt: "Touro", licenseRef: "LIC-ESM-2026-01" } },
          { id: "v2", type: "cover", version: 1, position: 1, payload: { demoRoute: "/demos/crash", assetId: A("d"), alt: "Crash bloqueado", licenseRef: "LIC-ESM-2026-02" } },
          { id: "v3", type: "cover", version: 1, position: 2, payload: { demoRoute: "/jogos/pg/fortune-tiger", assetId: A("d"), alt: "PGSoft", licenseRef: "LIC-ESM-2026-03" } },
          { id: "v4", type: "cover", version: 1, position: 3, payload: { demoRoute: "/demos/jade-hare", assetId: A("d"), alt: "Sem licença válida", licenseRef: "INVALIDA" } },
          {
            id: "b_bad",
            type: "brand",
            version: 1,
            position: 0,
            payload: { tradeName: "Outra Marca", primaryLogo: "logoFull", symbol: "symbol", wordmark: "wordmark", favicon: "logoFull", primaryColor: "#B88245", accentColor: "#E4B779", tagline: "X" },
          },
          {
            id: "b_ok",
            type: "brand",
            version: 1,
            position: 1,
            payload: { tradeName: "NobreBet", primaryLogo: "logoFull", symbol: "symbol", wordmark: "wordmark", favicon: "logoFull", primaryColor: "#B88245", accentColor: "#E4B779", tagline: "Homologação institucional transparente." },
          },
        ],
        coverAssets,
      ),
    );
    expect(out.categories.destaques).toEqual({ label: "Curadoria Editorial", description: "Seleção de demonstrações." });
    expect(out.categories.slots).toBeUndefined();
    expect(Object.keys(out.covers)).toEqual(["/demos/obsidian-bull"]);
    expect(out.covers["/demos/obsidian-bull"].src).toBe(`/api/cms/asset/${A("d")}?w=480`);
    expect(out.brand).toMatchObject({ tradeName: "NobreBet", primaryLogo: "/brand/nobrebet/logo-full.webp", primaryColor: "#B88245" });
    expect(JSON.stringify(out)).not.toMatch(/crash|fortune-tiger/i);
  });
});
