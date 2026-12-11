// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/auth-session", () => ({
  requirePlayerGameAccess: vi.fn(async () => ({
    ok: true,
    actor: {
      id: "usr_synth_lab_test",
      email: "player@lab.igaming.test",
      syntheticHandle: "syn_test",
      displayName: "Player Test",
      role: "PLAYER",
      status: "ACTIVE",
      sessionId: "sess_test",
    },
  })),
}));

import { GET as getLabCatalog } from "@/app/api/game-lab-13d2/catalog/route";
import { POST as postLabDemoRound } from "@/app/api/game-lab-13d2/demo-round/route";
import { GET as getLabSession } from "@/app/api/game-lab-13d2/session/route";
import { MascotRenderer, SceneCompositor, SpriteRenderer } from "@/components/game-lab-13d2/ScenePrimitives";
import { FixtureProvider, ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import { AUDITED_PORTFOLIO_40 } from "@/lib/game-lab-13d2/portfolio-registry";
import { TextureManager } from "@/lib/game-lab-13d2/runtime-controllers";

afterEach(() => {
  cleanup();
  TextureManager.clear();
});

describe("Mission 13D.2 Multi-Provider Game Lab, 40 Titles & Shared Components", () => {
  it("mantem inventario honesto de 40 titulos (13+12+9+6) e 3 demos originais", () => {
    expect(AUDITED_PORTFOLIO_40).toHaveLength(40);
    expect(ORIGINAL_FORTUNE_DEMOS).toHaveLength(3);

    const byGroup = AUDITED_PORTFOLIO_40.reduce<Record<string, number>>((acc, item) => {
      acc[item.providerGroup] = (acc[item.providerGroup] ?? 0) + 1;
      return acc;
    }, {});
    expect(byGroup["PG Soft"]).toBe(13);
    expect(byGroup["TaDa Gaming"]).toBe(12);
    expect(byGroup["Pragmatic Play"]).toBe(9);
    expect(byGroup["Outros"]).toBe(6);

    const implemented = AUDITED_PORTFOLIO_40.filter((g) => g.implementationStatus === "IMPLEMENTED_ORIGINAL_DEMO");
    const specOnly = AUDITED_PORTFOLIO_40.filter((g) => g.implementationStatus === "AUDIT_AND_SPEC_ONLY");
    expect(implemented).toHaveLength(3);
    expect(specOnly).toHaveLength(37);
    expect(AUDITED_PORTFOLIO_40.every((g) => g.license === "LICENSE_BLOCKED")).toBe(true);
  });

  it("rotas /api/game-lab-13d2/{catalog,session,demo-round} operam fail-closed sem ledger/dinheiro", async () => {
    const resCat = await getLabCatalog(new NextRequest("http://127.0.0.1:3304/api/game-lab-13d2/catalog"));
    expect(resCat.status).toBe(200);
    const catJson = await resCat.json();
    expect(catJson.total_audited_titles).toBe(40);
    expect(catJson.implemented_original_demos).toBe(3);
    expect(catJson.real_money_enabled).toBe(false);
    expect(catJson.ledger_connected).toBe(false);

    const okSess = await getLabSession(new NextRequest("http://127.0.0.1:3304/api/game-lab-13d2/session?demo=obsidian-bull"));
    expect(okSess.status).toBe(200);
    const sessJson = await okSess.json();
    expect(sessJson.demo_slug).toBe("obsidian-bull");
    expect(sessJson.real_money_enabled).toBe(false);

    const badSess = await getLabSession(new NextRequest("http://127.0.0.1:3304/api/game-lab-13d2/session?demo=unknown"));
    expect(badSess.status).toBe(400);

    const okRound = await postLabDemoRound(
      new NextRequest("http://127.0.0.1:3304/api/game-lab-13d2/demo-round", {
        method: "POST",
        body: JSON.stringify({ demo: "jade-hare", scenario_index: 0, current_credits_minor: 100000 }),
      }),
    );
    expect(okRound.status).toBe(200);
    const rJson = await okRound.json();
    expect(rJson.credits_after_minor).toBe(100250);
    expect(rJson.ledger_connected).toBe(false);

    const badRound = await postLabDemoRound(
      new NextRequest("http://127.0.0.1:3304/api/game-lab-13d2/demo-round", {
        method: "POST",
        body: JSON.stringify({ demo: "fortune-mouse", scenario_index: 0, current_credits_minor: 100000 }),
      }),
    );
    expect(badRound.status).toBe(400);
  });

  it("componentes compartilhados SpriteRenderer, MascotRenderer, TextureManager e SceneCompositor funcionam", () => {
    const spec = ORIGINAL_FORTUNE_DEMOS[1]!; // obsidian-bull
    TextureManager.preload([spec.webpSrc]);
    expect(TextureManager.has(spec.webpSrc)).toBe(true);
    expect(() => FixtureProvider.getSession("invalid")).toThrow();

    render(
      <SceneCompositor
        mascotSlot={<MascotRenderer spec={spec} visualState="IDLE" scenarioLabel="Cenário 1" reducedMotion />}
        stageSlot={
          <SpriteRenderer jpgSrc={spec.jpgSrc} webpSrc={spec.webpSrc} avifSrc={spec.avifSrc} alt={spec.mascotAlt} />
        }
        statusSlot={<div data-testid="st">Pronto</div>}
        countersSlot={<div data-testid="ct">1.000,00 FCRED</div>}
      />,
    );
    expect(screen.getByTestId("lab-scene-compositor")).toBeTruthy();
    expect(screen.getByTestId("lab-mascot-renderer").textContent).toContain("Guardião Touro Obsidiana");
    expect(screen.getByTestId("st").textContent).toBe("Pronto");
  });
});
