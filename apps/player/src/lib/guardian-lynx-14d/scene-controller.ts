"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LynxAudioCueId } from "./audio-engine";

export type LynxScenePhase = "IDLE" | "PREPARE" | "PLAY" | "HOLD" | "EXIT";
export type LynxExpressionId = "neutral" | "alert" | "smile" | "surprise" | "roar" | "eyes_closed";
export type LynxPoseId = "standing" | "crossed_arms" | "open_hand" | "side_step" | "raised_arms" | "golden_pose";

export const LYNX_EXPRESSIONS: ReadonlyArray<{ id: LynxExpressionId; label: string }> = [
  { id: "neutral", label: "Neutro" },
  { id: "alert", label: "Atenção" },
  { id: "smile", label: "Sorriso" },
  { id: "surprise", label: "Surpresa" },
  { id: "roar", label: "Rugido" },
  { id: "eyes_closed", label: "Olhos fechados" },
];

export const LYNX_POSES: ReadonlyArray<{ id: LynxPoseId; label: string }> = [
  { id: "standing", label: "Repouso" },
  { id: "crossed_arms", label: "Braços cruzados" },
  { id: "open_hand", label: "Mão aberta" },
  { id: "side_step", label: "Deslocamento" },
  { id: "raised_arms", label: "Braços erguidos" },
  { id: "golden_pose", label: "Pose dourada" },
];

const PHASE_DURATION_MS: Record<Exclude<LynxScenePhase, "IDLE">, number> = {
  PREPARE: 220,
  PLAY: 880,
  HOLD: 1350,
  EXIT: 360,
};

export interface LynxSceneState {
  readonly phase: LynxScenePhase;
  readonly phaseProgress: number;
  readonly expression: LynxExpressionId;
  readonly pose: LynxPoseId;
  readonly goldenActive: boolean;
  readonly paused: boolean;
}

export function stepScenePhase(current: LynxScenePhase): LynxScenePhase {
  switch (current) {
    case "IDLE":
      return "PREPARE";
    case "PREPARE":
      return "PLAY";
    case "PLAY":
      return "HOLD";
    case "HOLD":
      return "EXIT";
    case "EXIT":
      return "IDLE";
  }
}

export function useLynxSceneController({
  reducedMotion,
  onCue,
}: {
  reducedMotion: boolean;
  onCue?: (cue: LynxAudioCueId) => void;
}) {
  const [state, setState] = useState<LynxSceneState>({
    phase: "IDLE",
    phaseProgress: 0,
    expression: "neutral",
    pose: "standing",
    goldenActive: false,
    paused: false,
  });

  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const onCueRef = useRef(onCue);
  useEffect(() => {
    onCueRef.current = onCue;
  }, [onCue]);

  const clearScheduled = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => clearScheduled, [clearScheduled]);

  useEffect(() => {
    if (state.paused || state.phase === "IDLE") return;
    const dur = reducedMotion ? 16 : PHASE_DURATION_MS[state.phase];
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / Math.max(1, dur));
      setState((prev) => (prev.phase === "IDLE" || prev.paused ? prev : { ...prev, phaseProgress: progress }));
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    timerRef.current = window.setTimeout(() => {
      setState((prev) => {
        const nextPhase = stepScenePhase(prev.phase);
        if (nextPhase === "IDLE") {
          onCueRef.current?.("scene_exit");
          return { ...prev, phase: "IDLE", phaseProgress: 0 };
        }
        return { ...prev, phase: nextPhase, phaseProgress: 0 };
      });
    }, dur);

    return clearScheduled;
  }, [state.phase, state.paused, reducedMotion, clearScheduled]);

  const triggerExpression = useCallback((expression: LynxExpressionId) => {
    onCueRef.current?.("ui_click");
    setState((prev) => ({
      ...prev,
      expression,
      phase: prev.phase === "IDLE" ? "PREPARE" : prev.phase,
      phaseProgress: 0,
      paused: false,
    }));
  }, []);

  const triggerPose = useCallback((pose: LynxPoseId) => {
    onCueRef.current?.("character_gesture");
    onCueRef.current?.("cloth_move");
    setState((prev) => ({
      ...prev,
      pose,
      goldenActive: pose === "golden_pose" ? true : prev.goldenActive,
      phase: "PREPARE",
      phaseProgress: 0,
      paused: false,
    }));
  }, []);

  const toggleGolden = useCallback(() => {
    onCueRef.current?.("scene_enter");
    setState((prev) => {
      const nextGolden = !prev.goldenActive;
      return {
        ...prev,
        goldenActive: nextGolden,
        pose: nextGolden ? "golden_pose" : prev.pose === "golden_pose" ? "standing" : prev.pose,
        phase: "PREPARE",
        phaseProgress: 0,
        paused: false,
      };
    });
  }, []);

  const togglePause = useCallback(() => {
    onCueRef.current?.("ui_click");
    setState((prev) => ({ ...prev, paused: !prev.paused }));
  }, []);

  const cancel = useCallback(() => {
    clearScheduled();
    onCueRef.current?.("scene_exit");
    setState({
      phase: "IDLE",
      phaseProgress: 0,
      expression: "neutral",
      pose: "standing",
      goldenActive: false,
      paused: false,
    });
  }, [clearScheduled]);

  return { state, triggerExpression, triggerPose, toggleGolden, togglePause, cancel };
}

export interface LynxRigFramePose {
  readonly pelvisY: number;
  readonly pelvisX: number;
  readonly spineRot: number;
  readonly spineScaleY: number;
  readonly neckRot: number;
  readonly headX: number;
  readonly headY: number;
  readonly headRot: number;
  readonly earLRot: number;
  readonly earRRot: number;
  readonly armLRot: number;
  readonly armRRot: number;
  readonly armLY: number;
  readonly armRY: number;
  readonly capeWaveAmp: number;
  readonly capeWaveFreq: number;
  readonly goldMix: number;
  readonly specularSweep: number;
  readonly fullPoseWeight: number;
}

export function evaluateLynxRigV2(params: {
  elapsedSec: number;
  pose: LynxPoseId;
  goldenActive: boolean;
  phase: LynxScenePhase;
  phaseProgress: number;
  isSpinning: boolean;
  isRevealed: boolean;
  won: boolean;
  reducedMotion: boolean;
}): LynxRigFramePose {
  const { elapsedSec, pose, goldenActive, phase, phaseProgress, isSpinning, isRevealed, won, reducedMotion } = params;
  const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 2.1);
  const earTwitch = reducedMotion ? 0 : Math.sin(elapsedSec * 3.7) * 0.045 + Math.cos(elapsedSec * 1.9) * 0.025;

  let armLRot = 0.08 + breath * 0.025;
  let armRRot = -0.08 - breath * 0.025;
  let armLY = 0;
  let armRY = 0;
  let pelvisX = 0;
  let headRot = breath * 0.018;
  let spineRot = 0;
  let capeWaveAmp = reducedMotion ? 0 : 7 + breath * 1.8;
  let capeWaveFreq = 2.4;

  const actBias = phase === "PLAY" || phase === "HOLD" ? 1 : phase === "PREPARE" ? phaseProgress : phase === "EXIT" ? 1 - phaseProgress : 0.85;

  if (isSpinning && !reducedMotion) {
    armLRot = 0.28 + Math.sin(elapsedSec * 7.5) * 0.22;
    armRRot = -0.28 - Math.cos(elapsedSec * 7.5) * 0.22;
    armLY = -6;
    armRY = -6;
    capeWaveAmp = 14;
    capeWaveFreq = 4.2;
  } else if (pose === "open_hand") {
    armLRot = -0.34 * actBias;
    armRRot = 0.14 * actBias;
    armLY = -8 * actBias;
    headRot = 0.05 * actBias;
  } else if (pose === "side_step") {
    pelvisX = 16 * actBias;
    spineRot = -0.04 * actBias;
    armLRot = -0.18 * actBias;
    armRRot = 0.22 * actBias;
    capeWaveAmp = reducedMotion ? 0 : 11;
  } else if (pose === "raised_arms") {
    armLRot = -0.78 * actBias;
    armRRot = 0.78 * actBias;
    armLY = -16 * actBias;
    armRY = -16 * actBias;
    capeWaveAmp = reducedMotion ? 0 : 13;
  }

  const showGold = goldenActive || pose === "golden_pose" || (isRevealed && won);
  const goldMix = showGold ? (reducedMotion ? 1 : Math.min(1, 0.85 + 0.15 * Math.sin(elapsedSec * 3))) : 0;
  const specularSweep = showGold && !reducedMotion ? (elapsedSec * 0.45) % 1 : 0;
  const fullPoseWeight = pose === "crossed_arms" || pose === "raised_arms" || pose === "golden_pose" ? actBias : 0;

  return {
    pelvisY: breath * 2.4,
    pelvisX,
    spineRot,
    spineScaleY: 1 + breath * 0.012,
    neckRot: headRot * 0.45,
    headX: pelvisX * 0.25,
    headY: breath * 1.4,
    headRot,
    earLRot: earTwitch - (isSpinning ? 0.05 : 0),
    earRRot: -earTwitch + (isSpinning ? 0.05 : 0),
    armLRot,
    armRRot,
    armLY,
    armRY,
    capeWaveAmp,
    capeWaveFreq,
    goldMix,
    specularSweep,
    fullPoseWeight,
  };
}
