// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMERALD_CATALOG_CARDS, EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { EmeraldParameterPanel } from "@/components/presentation-05d/EmeraldParameterPanel";
import { EmeraldPresentationStage } from "@/components/presentation-05d/EmeraldPresentationStage";
import { validateEducationalParams } from "@/lib/presentation/catalog-v1";
import { ConsumerState } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO 11C — Simplificação Visual e Palco First", () => {
  it("EmeraldModelCard exibe apenas arte, título, categoria e ação única sem métricas promocionais", () => {
    const roulette = EMERALD_CATALOG_CARDS.find((c) => c.modelId === "roulette_eu")!;
    render(<EmeraldModelCard item={roulette} priorityImage />);

    const link = screen.getByRole("link", { name: /Roleta Europeia/i });
    expect(link.getAttribute("href")).toBe("/simulation/roulette_eu");
    expect(screen.getByText("Mesa Clássica")).toBeTruthy();
    expect(screen.getByText("Abrir")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/RTP|multiplicador|usuários ativos|popular/i);
  });

  it("EmeraldParameterPanel em playerMode remove seletor de modelos e preserva CTA + validação FCRED", () => {
    const fixtures = getFixturesForModel("dice");
    render(
      <EmeraldParameterPanel
        modelId="dice"
        fixtures={fixtures}
        selectedFixtureId={fixtures[0]!.id}
        paramInput={{ mode: "EXACT", stakeMinor: 50, target: 6 }}
        stakeRawInput="50"
        paramValidation={validateEducationalParams("dice", { mode: "EXACT", stakeMinor: 50, target: 6 })}
        visualState="IDLE"
        playerMode
        onSelectModel={vi.fn()}
        onSelectFixture={vi.fn()}
        onChangeMode={vi.fn()}
        onChangeStakeRaw={vi.fn()}
        onChangeTargetRaw={vi.fn()}
        onChangeChoice={vi.fn()}
        onStart={vi.fn()}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
        onRestoreDefaults={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("select-model-roulette_eu")).toBeNull();
    expect(screen.getByTestId("param-validation-error")).toBeTruthy();
    expect((screen.getByTestId("start-demo-btn") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Créditos fictícios FCRED/i)).toBeTruthy();
  });

  it("EmeraldPresentationStage em playerMode remove badges de SDK/infra e mantém fallback acessível", () => {
    render(
      <EmeraldPresentationStage
        title="Roleta Europeia"
        subtitle="37 casas"
        visualState="IDLE"
        ariaAnnouncement=""
        errorMessage={null}
        soundEnabled={false}
        soundVolume={0.35}
        reducedMotion={false}
        fallbackActive={false}
        fallbackReason={null}
        consumerState={ConsumerState.IDLE}
        playerMode
        onToggleSound={vi.fn()}
        onChangeVolume={vi.fn()}
        onToggleReducedMotion={vi.fn()}
        onToggleFallback={vi.fn()}
        onRecoverError={vi.fn()}
        stageSlot={<div data-testid="mock-stage">Palco</div>}
        fallbackSlot={<div data-testid="mock-fallback">Fallback</div>}
        controlsSlot={<div data-testid="mock-controls">Controles</div>}
        explanationSlot={<div data-testid="mock-result">Resultado</div>}
      />,
    );

    expect(screen.queryByTestId("sdk-runtime-badge")).toBeNull();
    expect(screen.queryByTestId("data-source-badge")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Roleta Europeia" })).toBeTruthy();
    expect(screen.getByTestId("toggle-fallback-btn")).toBeTruthy();
    expect(screen.getByTestId("toggle-stage-options-btn")).toBeTruthy();
  });
});
