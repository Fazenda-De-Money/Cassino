import { describe, expect, it } from "vitest";
import {
  easeOutCubic,
  FORBIDDEN_MOTION_EFFECTS,
  MOTION_BOUNDS_MS,
  MOTION_DURATION_MS,
  MOTION_PRESETS,
  resolveMotionDuration,
} from "@/lib/motion/motion-tokens";

describe("motion-tokens (Mission 05D)", () => {
  it("respeita todas as janelas propostas de duração", () => {
    expect(MOTION_DURATION_MS.hover).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.hover.min);
    expect(MOTION_DURATION_MS.hover).toBeLessThanOrEqual(MOTION_BOUNDS_MS.hover.max);
    expect(MOTION_DURATION_MS.press).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.press.min);
    expect(MOTION_DURATION_MS.press).toBeLessThanOrEqual(MOTION_BOUNDS_MS.press.max);
    expect(MOTION_DURATION_MS.modal).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.modal.min);
    expect(MOTION_DURATION_MS.modal).toBeLessThanOrEqual(MOTION_BOUNDS_MS.modal.max);
    expect(MOTION_DURATION_MS.drawer).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.drawer.min);
    expect(MOTION_DURATION_MS.drawer).toBeLessThanOrEqual(MOTION_BOUNDS_MS.drawer.max);
    expect(MOTION_DURATION_MS.screenTransition).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.screenTransition.min);
    expect(MOTION_DURATION_MS.screenTransition).toBeLessThanOrEqual(MOTION_BOUNDS_MS.screenTransition.max);
    expect(MOTION_DURATION_MS.stagePresentation).toBeGreaterThanOrEqual(MOTION_BOUNDS_MS.stagePresentation.min);
    expect(MOTION_DURATION_MS.stagePresentation).toBeLessThanOrEqual(MOTION_BOUNDS_MS.stagePresentation.max);
  });

  it("zera duração em reducedMotion e preserva easing monotônico", () => {
    expect(resolveMotionDuration(MOTION_DURATION_MS.hover, true)).toBe(0);
    expect(resolveMotionDuration(MOTION_DURATION_MS.hover, false)).toBe(150);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(Object.keys(MOTION_PRESETS)).toEqual([
      "enter",
      "exit",
      "loading",
      "expand",
      "modalClose",
      "stateTransition",
    ]);
    expect(FORBIDDEN_MOTION_EFFECTS).toContain("near_miss");
  });
});
