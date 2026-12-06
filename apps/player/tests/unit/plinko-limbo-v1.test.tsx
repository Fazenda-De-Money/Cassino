// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EMERALD_CATALOG_CARDS } from "@/components/catalog/EmeraldModelCard";
import { EmeraldLimboStage, formatLimboX100 } from "@/components/presentation-05d/models/EmeraldLimboStage";
import { EmeraldPlinkoStage } from "@/components/presentation-05d/models/EmeraldPlinkoStage";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import { CATALOG_V1_MODELS, validateEducationalParams } from "@/lib/presentation/catalog-v1";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { validateEventBookV1 } from "@/lib/presentation/validate-event-book";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO V1 — Plinko e Limbo", () => {
  it("valida as 4 fixtures sintéticas oficiais via validateEventBookV1", () => {
    const plinkoFixtures = getFixturesForModel("plinko");
    const limboFixtures = getFixturesForModel("limbo");
    expect(plinkoFixtures).toHaveLength(2);
    expect(limboFixtures).toHaveLength(2);

    for (const entry of [...plinkoFixtures, ...limboFixtures]) {
      const res = validateEventBookV1(entry.book);
      expect(res.valid, `${entry.id}: ${res.errors.join("; ")}`).toBe(true);
      expect(res.errors).toEqual([]);
    }
  });

  it("cria pares de adaptadores com sceneProfile esperado", () => {
    const plinkoSpec = getFixturesForModel("plinko")[0]!.book.presentation;
    const plinkoPair = createStageAdapterPair("plinko");
    expect(plinkoPair.primary.supports(plinkoSpec)).toBe(true);
    expect(plinkoPair.fallback.supports(plinkoSpec)).toBe(true);

    const limboSpec = getFixturesForModel("limbo")[0]!.book.presentation;
    const limboPair = createStageAdapterPair("limbo");
    expect(limboPair.primary.supports(limboSpec)).toBe(true);
    expect(limboPair.fallback.supports(limboSpec)).toBe(true);
  });

  it("renderiza EmeraldPlinkoStage em modo visual e fallback textual com reducedMotion", () => {
    const { rerender } = render(
      <EmeraldPlinkoStage
        path={["L", "R", "L", "L", "L", "L", "L", "L"]}
        bucket={1}
        mode="MEDIUM"
        won={true}
        visualState="COMPLETED"
        progress={1}
        reducedMotion={true}
        useFallback={false}
        accessibleText="Cesto 1 selecionado no modo MEDIUM"
      />,
    );
    expect(screen.getByTestId("plinko-stage")).toBeTruthy();
    expect(screen.getByTestId("plinko-visual")).toBeTruthy();
    expect(screen.getByTestId("plinko-accessible-summary").textContent).toContain("Cesto 1");

    rerender(
      <EmeraldPlinkoStage
        path={["L", "L", "R", "R", "L", "L", "R", "R"]}
        bucket={4}
        mode="MEDIUM"
        won={false}
        visualState="COMPLETED"
        progress={1}
        reducedMotion={true}
        useFallback={true}
        accessibleText="Cesto 4 selecionado sem retorno"
      />,
    );
    expect(screen.getByTestId("plinko-text-fallback").textContent).toContain("Cesto 4");
  });

  it("renderiza EmeraldLimboStage e formata multiplicadores inteiros x100 corretamente", () => {
    expect(formatLimboX100(436)).toBe("4,36×");
    expect(formatLimboX100(960000)).toBe("9.600,00×");

    const { rerender } = render(
      <EmeraldLimboStage
        roll={2201}
        resultX100={436}
        targetX100={400}
        mode="TARGET_4X"
        won={true}
        visualState="COMPLETED"
        progress={1}
        reducedMotion={true}
        useFallback={false}
        accessibleText="Multiplicador 4,36x atingiu alvo 4,00x"
      />,
    );
    expect(screen.getByTestId("limbo-stage")).toBeTruthy();
    expect(screen.getByTestId("limbo-counter-value").textContent).toBe("4,36×");
    expect(screen.getByTestId("limbo-accessible-summary").textContent).toContain("Condição atendida");

    rerender(
      <EmeraldLimboStage
        roll={5999}
        resultX100={160}
        targetX100={1000}
        mode="TARGET_10X"
        won={false}
        visualState="COMPLETED"
        progress={1}
        reducedMotion={true}
        useFallback={true}
        accessibleText="Multiplicador 1,60x abaixo do alvo 10,00x"
      />,
    );
    expect(screen.getByTestId("limbo-text-fallback").textContent).toContain("1,60×");
  });

  it("registra plinko e limbo no CATALOG_V1 e EMERALD_CATALOG_CARDS com parâmetros válidos", () => {
    expect(CATALOG_V1_MODELS.plinko.title).toBe("Pirâmide Plinko");
    expect(CATALOG_V1_MODELS.limbo.title).toBe("Multiplicador Alvo");
    expect(EMERALD_CATALOG_CARDS.some((c) => c.modelId === "plinko")).toBe(true);
    expect(EMERALD_CATALOG_CARDS.some((c) => c.modelId === "limbo")).toBe(true);

    expect(validateEducationalParams("plinko", { mode: "MEDIUM", stakeMinor: 1000 }).valid).toBe(true);
    expect(validateEducationalParams("limbo", { mode: "TARGET_10X", stakeMinor: 500 }).valid).toBe(true);
  });
});
