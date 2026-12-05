// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EmeraldCoinStage,
  EmeraldDiceStage,
  EmeraldParameterPanel,
  EmeraldRouletteSvg,
  EmeraldSlotsSvg,
} from "@/components/presentation-05d";
import { validateEducationalParams } from "@/lib/presentation/catalog-v1";
import { getFixturesForModel } from "@/lib/presentation/fixtures";

describe("Modelos Visuais e Painel de Parâmetros (Mission 05D)", () => {
  afterEach(() => cleanup());

  it("renderiza os 4 modelos visuais e seus fallbacks sem alterar resultados", () => {
    render(
      <div>
        <EmeraldRouletteSvg
          pocket={19}
          mode="RED"
          won={true}
          visualState="COMPLETED"
          progress={1}
          reducedMotion={false}
          accessibleText="Casa 19 RED"
        />
        <EmeraldSlotsSvg
          symbols={["CHERRY", "LEMON", "CHERRY"]}
          targets={["reel:0", "reel:2"]}
          ruleId="DOUBLE_CHERRY"
          won={true}
          visualState="COMPLETED"
          progress={1}
          reducedMotion={false}
          accessibleText="CHERRY LEMON CHERRY"
        />
        <EmeraldDiceStage
          diceFace={6}
          mode="EXACT"
          won={true}
          visualState="COMPLETED"
          progress={1}
          reducedMotion={false}
          useFallback={true}
          accessibleText="Dado face 6"
        />
        <EmeraldCoinStage
          face="COROA"
          choice="CARA"
          won={false}
          visualState="COMPLETED"
          progress={1}
          reducedMotion={false}
          useFallback={true}
          accessibleText="Moeda COROA"
        />
      </div>,
    );

    expect(screen.getByTestId("roulette-svg-stage")).toBeTruthy();
    expect(screen.getByTestId("slots-svg-stage")).toBeTruthy();
    expect(screen.getByTestId("dice-text-fallback")).toBeTruthy();
    expect(screen.getByTestId("coinflip-text-fallback")).toBeTruthy();
  });

  it("bloqueia Iniciar demonstração quando parâmetros são inválidos ou apresentação está rodando", () => {
    const onStart = vi.fn();
    const fixtures = getFixturesForModel("dice");
    const invalidValidation = validateEducationalParams("dice", {
      mode: "EXACT",
      stakeMinor: 50,
      target: 6,
    });

    const { rerender } = render(
      <EmeraldParameterPanel
        modelId="dice"
        fixtures={fixtures}
        selectedFixtureId={fixtures[0]!.id}
        paramInput={{ mode: "EXACT", stakeMinor: 50, target: 6 }}
        stakeRawInput="50"
        paramValidation={invalidValidation}
        visualState="IDLE"
        onSelectModel={vi.fn()}
        onSelectFixture={vi.fn()}
        onChangeMode={vi.fn()}
        onChangeStakeRaw={vi.fn()}
        onChangeTargetRaw={vi.fn()}
        onChangeChoice={vi.fn()}
        onStart={onStart}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
        onRestoreDefaults={vi.fn()}
      />,
    );

    expect(screen.getByTestId("param-validation-error")).toBeTruthy();
    expect((screen.getByTestId("start-demo-btn") as HTMLButtonElement).disabled).toBe(true);

    const validValidation = validateEducationalParams("dice", {
      mode: "EXACT",
      stakeMinor: 1000,
      target: 6,
    });
    rerender(
      <EmeraldParameterPanel
        modelId="dice"
        fixtures={fixtures}
        selectedFixtureId={fixtures[0]!.id}
        paramInput={{ mode: "EXACT", stakeMinor: 1000, target: 6 }}
        stakeRawInput="1000"
        paramValidation={validValidation}
        visualState="PLAYING"
        onSelectModel={vi.fn()}
        onSelectFixture={vi.fn()}
        onChangeMode={vi.fn()}
        onChangeStakeRaw={vi.fn()}
        onChangeTargetRaw={vi.fn()}
        onChangeChoice={vi.fn()}
        onStart={onStart}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
        onRestoreDefaults={vi.fn()}
      />,
    );

    expect((screen.getByTestId("start-demo-btn") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("skip-result-btn") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("toggle-rules-btn"));
    expect(screen.getByTestId("catalog-rules-content")).toBeTruthy();
  });
});
