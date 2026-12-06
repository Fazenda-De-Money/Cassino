/**
 * Tokens compartilhados do Motion System — Esmeralda Clássica (Mission 05D).
 * Animações limitadas, interrompíveis e informativas sem estímulo compulsivo.
 */

export const MOTION_DURATION_MS = {
  hover: 150,
  press: 100,
  modal: 210,
  drawer: 240,
  screenTransition: 180,
  expand: 200,
  stateTransition: 180,
  loading: 900,
  stagePresentation: 1400,
} as const;

export const MOTION_BOUNDS_MS = {
  hover: { min: 120, max: 180 },
  press: { min: 80, max: 120 },
  modal: { min: 180, max: 240 },
  drawer: { min: 200, max: 280 },
  screenTransition: { min: 150, max: 220 },
  stagePresentation: { min: 800, max: 2000 },
} as const;

export const MOTION_EASING = {
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
  standard: "cubic-bezier(0.2, 0, 0, 1)",
  exit: "cubic-bezier(0.4, 0, 1, 1)",
  decelerate: "cubic-bezier(0.12, 0.88, 0.24, 1)",
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
} as const;

export const MOTION_OPACITY = {
  hidden: 0,
  muted: 0.72,
  visible: 1,
} as const;

export const MOTION_TRANSFORM = {
  enterTranslateY: "8px",
  pressScale: 0.97,
  modalCloseScale: 0.97,
  settledScale: 1,
} as const;

export const MOTION_PRESETS = {
  enter: {
    durationMs: MOTION_DURATION_MS.screenTransition,
    easing: MOTION_EASING.out,
    fromOpacity: MOTION_OPACITY.hidden,
    toOpacity: MOTION_OPACITY.visible,
    fromTransform: `translateY(${MOTION_TRANSFORM.enterTranslateY})`,
    toTransform: "translateY(0)",
  },
  exit: {
    durationMs: MOTION_DURATION_MS.modal,
    easing: MOTION_EASING.exit,
    fromOpacity: MOTION_OPACITY.visible,
    toOpacity: MOTION_OPACITY.hidden,
    fromTransform: `scale(${MOTION_TRANSFORM.settledScale})`,
    toTransform: `scale(${MOTION_TRANSFORM.modalCloseScale})`,
  },
  loading: {
    durationMs: MOTION_DURATION_MS.loading,
    easing: MOTION_EASING.standard,
    fromOpacity: MOTION_OPACITY.muted,
    toOpacity: MOTION_OPACITY.visible,
  },
  expand: {
    durationMs: MOTION_DURATION_MS.expand,
    easing: MOTION_EASING.standard,
    fromOpacity: MOTION_OPACITY.hidden,
    toOpacity: MOTION_OPACITY.visible,
    fromTransform: `scale(${MOTION_TRANSFORM.modalCloseScale})`,
    toTransform: `scale(${MOTION_TRANSFORM.settledScale})`,
  },
  modalClose: {
    durationMs: MOTION_DURATION_MS.modal,
    easing: MOTION_EASING.exit,
    fromOpacity: MOTION_OPACITY.visible,
    toOpacity: MOTION_OPACITY.hidden,
    fromTransform: `scale(${MOTION_TRANSFORM.settledScale})`,
    toTransform: `scale(${MOTION_TRANSFORM.modalCloseScale})`,
  },
  stateTransition: {
    durationMs: MOTION_DURATION_MS.stateTransition,
    easing: MOTION_EASING.standard,
    fromOpacity: MOTION_OPACITY.muted,
    toOpacity: MOTION_OPACITY.visible,
  },
} as const;

export const FORBIDDEN_MOTION_EFFECTS = [
  "near_miss",
  "false_outcome",
  "disproportionate_confetti",
  "urgency_countdown",
  "auto_play_rounds",
  "loss_chasing_stimuli",
] as const;

export function resolveMotionDuration(durationMs: number, reducedMotion: boolean): number {
  if (reducedMotion || !Number.isFinite(durationMs) || durationMs <= 0) {
    return 0;
  }
  return Math.round(durationMs);
}

export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

const activeAnimations = new WeakMap<Element, Animation>();

/**
 * Executa animação compositor-only (transform/opacity) via Web Animations API
 * com cancelamento imediato da animação anterior no mesmo elemento e fallback em reducedMotion.
 */
export function runCompositorAnimation(
  element: Element | null,
  keyframes: Keyframe[],
  options: { durationMs: number; easing?: string; reducedMotion?: boolean },
): Animation | null {
  if (!element) return null;
  const previous = activeAnimations.get(element);
  if (previous) {
    previous.cancel();
    activeAnimations.delete(element);
  }
  const sysReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = resolveMotionDuration(options.durationMs, Boolean(options.reducedMotion || sysReduced));
  if (duration === 0 || typeof element.animate !== "function") {
    return null;
  }
  const anim = element.animate(keyframes, {
    duration,
    easing: options.easing ?? MOTION_EASING.out,
    fill: "both",
  });
  activeAnimations.set(element, anim);
  return anim;
}
