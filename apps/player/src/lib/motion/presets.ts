import { MOTION_SPRINGS } from "./springs";
import { MOTION_CURVES, MOTION_DURATIONS, MOTION_TRANSITIONS } from "./transitions";

/** Presets reutilizáveis (compositor GPU: transform + opacity; blur restrito a ícones pequenos). */
export const MOTION_PRESETS = {
  press: { whileTap: { scale: 0.97 }, transition: MOTION_TRANSITIONS.press },
  fade: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: MOTION_TRANSITIONS.fade,
  },
  originPopover: {
    initial: { opacity: 0, scale: 0.95, y: 6 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: 4 },
    transition: { duration: MOTION_DURATIONS.short, ease: MOTION_CURVES.enter },
  },
  iconBlurSwap: {
    initial: { opacity: 0, scale: 0.86, filter: "blur(3px)" },
    animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
    exit: { opacity: 0, scale: 0.86, filter: "blur(3px)" },
    transition: { duration: MOTION_DURATIONS.short, ease: MOTION_CURVES.enter },
  },
  accordion: {
    initial: { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1 },
    exit: { height: 0, opacity: 0 },
    transition: MOTION_TRANSITIONS.panel,
  },
  bottomSheet: {
    initial: { y: 24, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: 20, opacity: 0 },
    transition: MOTION_SPRINGS.overlay,
  },
  staggerItem: (index: number, reduced = false) => ({
    initial: reduced ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: reduced ? MOTION_TRANSITIONS.reduced : { delay: Math.min(index * 0.03, 0.15), duration: 0.18 },
  }),
} as const;
