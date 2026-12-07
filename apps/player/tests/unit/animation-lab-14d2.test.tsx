// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AnimationLabWorkspace } from "@/components/animation-lab-14d2/AnimationLabWorkspace";
import {
  CHARACTER_ANIMATION_STATES,
  CHARACTER_ARCHETYPES,
  evaluateCharacterFrame,
} from "@/lib/animation-lab-14d2/character-rig";
import { evaluateLightingSnapshot } from "@/lib/animation-lab-14d2/environment-effects";

afterEach(() => {
  cleanup();
});

describe("Mission 14D.2 Advanced Character Animation System & Lab", () => {
  it("avalia os 7 estados independentes de rig e transicao de material deterministica", () => {
    expect(CHARACTER_ANIMATION_STATES).toHaveLength(7);
    expect(CHARACTER_ARCHETYPES.length).toBeGreaterThanOrEqual(9);

    const blinkStart = evaluateCharacterFrame("CHARACTER_BLINK", 0);
    const blinkPeak = evaluateCharacterFrame("CHARACTER_BLINK", 20);
    expect(blinkStart.eyelidClose).toBeLessThan(0.1);
    expect(blinkPeak.eyelidClose).toBeGreaterThan(0.8);

    const lookLeft = evaluateCharacterFrame("CHARACTER_LOOK", 38);
    const lookRight = evaluateCharacterFrame("CHARACTER_LOOK", 112);
    expect(lookLeft.gazeX).toBeGreaterThan(4);
    expect(lookRight.gazeX).toBeLessThan(-4);
    expect(lookLeft.headRot).not.toBe(lookRight.headRot);

    const gestureMid = evaluateCharacterFrame("CHARACTER_GESTURE", 52);
    expect(Math.abs(gestureMid.rightArmRot)).toBeGreaterThan(0.2);

    const transStart = evaluateCharacterFrame("CHARACTER_TRANSFORMATION", 0);
    const transEnd = evaluateCharacterFrame("CHARACTER_TRANSFORMATION", 150);
    expect(transStart.materialGoldMix).toBe(0);
    expect(transEnd.materialGoldMix).toBe(1);
    expect(transEnd.poseTransformMix).toBe(1);

    const retStart = evaluateCharacterFrame("CHARACTER_RETURN", 0);
    const retEnd = evaluateCharacterFrame("CHARACTER_RETURN", 120);
    expect(retStart.materialGoldMix).toBe(1);
    expect(retEnd.materialGoldMix).toBe(0);
  });

  it("calcula iluminacao ambiental e renderiza AnimationLabWorkspace com overlay neutro", () => {
    const forge = evaluateLightingSnapshot("golden_forge", 0);
    const emerald = evaluateLightingSnapshot("sanctuary_emerald", 0);
    expect(forge.goldBackdropAlpha).toBeGreaterThan(emerald.goldBackdropAlpha);

    render(<AnimationLabWorkspace />);
    expect(screen.getByTestId("animation-lab-root")).toBeTruthy();

    fireEvent.click(screen.getByTestId("state-btn-CHARACTER_TRANSFORMATION"));
    fireEvent.click(screen.getByTestId("anim-next-frame"));
    expect(screen.getByTestId("anim-frame-readout").textContent).toContain("Quadro 1 / 150");

    fireEvent.click(screen.getByTestId("open-neutral-overlay-btn"));
    const overlay = screen.getByTestId("neutral-result-overlay-14d2");
    const txt = overlay.textContent ?? "";
    expect(txt).toContain("450,00");
    expect(txt).not.toContain("Big Win");
    expect(txt).not.toContain("Mega Win");
    expect(txt).not.toContain("Super Mega Win");
  });
});
