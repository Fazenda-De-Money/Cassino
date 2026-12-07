// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { JadeHareExperience } from "@/components/jade-hare-14d4/JadeHareExperience";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import { JadeAudioSynth } from "@/lib/jade-hare-14d4/jade-audio-synth";
import {
  evaluateCinematicSequence14d51,
  evaluateRabbitFrame,
  RABBIT_ANIMATION_STATES,
} from "@/lib/jade-hare-14d4/rabbit-rig";
import { JADE_SCENE_SPECS } from "@/lib/jade-hare-14d4/scene-director";
import {
  HARE_SYMBOLS,
  mapEventBookToHare343Grid,
  PAYLINES_HARE_343,
} from "@/lib/jade-hare-14d4/symbols";

afterEach(() => {
  cleanup();
});

describe("Mission 14D.4 & 14D.5.1 Lebre de Jade 3-4-3", () => {
  it("mapeia geometria 3-4-3 com 10 linhas, placas sinteticas, 12 estados e fisica das orelhas", () => {
    expect(HARE_SYMBOLS).toHaveLength(8);
    expect(PAYLINES_HARE_343).toHaveLength(10);
    expect(RABBIT_ANIMATION_STATES).toHaveLength(12);
    expect(JADE_SCENE_SPECS).toHaveLength(8);

    const idle = mapEventBookToHare343Grid(["CHERRY", "LEMON", "CHERRY"], true, 0);
    expect(idle.columns[0]).toHaveLength(3);
    expect(idle.columns[1]).toHaveLength(4);
    expect(idle.columns[2]).toHaveLength(3);
    expect(idle.prizeBadges["1:0"]).toBe("1.000");

    const alt = mapEventBookToHare343Grid(["CHERRY", "LEMON", "CHERRY"], true, 1, true);
    expect(Object.keys(alt.prizeBadges).length).toBeGreaterThanOrEqual(5);

    const ear0 = evaluateRabbitFrame("RABBIT_EAR_MOVEMENT", 0);
    const ear30 = evaluateRabbitFrame("RABBIT_EAR_MOVEMENT", 30);
    expect(ear0.leftEarRot).not.toBe(ear30.leftEarRot);

    const cin = evaluateCinematicSequence14d51(0.45);
    expect(cin.active).toBe(true);
    expect(cin.goldMix).toBeGreaterThan(0.5);
  });

  it("exibe splash, entra no palco 3-4-3, abre guia de 10 linhas e ajusta volume", () => {
    const hareSpec = ORIGINAL_FORTUNE_DEMOS.find((d) => d.slug === "jade-hare")!;
    render(<JadeHareExperience spec={hareSpec} />);

    expect(screen.getByTestId("jade-hare-splash")).toBeTruthy();
    fireEvent.click(screen.getByTestId("hare-splash-start-btn"));

    const surface = screen.getByTestId("jade-hare-stage-root");
    expect(surface.textContent).toContain("DEMO FICTÍCIA");
    expect(screen.getByTestId("lab-credits-counter").textContent).toContain("1.000,00");

    fireEvent.click(screen.getByTestId("hare-info-btn"));
    const modal = screen.getByTestId("lab-info-modal");
    expect(modal.textContent).toContain("10 Linhas de Leitura (3-4-3)");
    const volSlider = screen.getByLabelText("Volume do áudio sintético");
    fireEvent.change(volSlider, { target: { value: "80" } });
    expect(JadeAudioSynth.getVolume()).toBeCloseTo(0.8, 2);
  });
});
