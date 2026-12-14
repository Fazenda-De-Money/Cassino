/** NobreBet Motion Design System — Curvas e durações canônicas */

export const MOTION_DURATIONS = {
  instant: 0,
  fast: 0.1,
  short: 0.15,
  normal: 0.2,
  medium: 0.26,
  long: 0.32,
  limit: 0.4,
} as const;

export const MOTION_CURVES = {
  enter: [0.16, 1, 0.3, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
  standard: [0.2, 0, 0, 1] as const,
  emphasized: [0.32, 0.72, 0, 1] as const,
  linear: [0, 0, 1, 1] as const,
} as const;

export const MOTION_TRANSITIONS = {
  press: { duration: MOTION_DURATIONS.fast, ease: MOTION_CURVES.enter },
  hover: { duration: MOTION_DURATIONS.short, ease: MOTION_CURVES.enter },
  fade: { duration: MOTION_DURATIONS.normal, ease: MOTION_CURVES.standard },
  panel: { duration: MOTION_DURATIONS.medium, ease: MOTION_CURVES.emphasized },
  sidebar: { duration: MOTION_DURATIONS.long, ease: MOTION_CURVES.standard },
  reduced: { duration: 0.01 },
} as const;
