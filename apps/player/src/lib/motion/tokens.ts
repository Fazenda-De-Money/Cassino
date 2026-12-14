/**
 * NobreBet — Motion Design System (INTERACTION-DESIGN-01)
 * Tokens centralizados de duração, easing, spring, escala e opacidade.
 * Regra: transições interrompíveis, sem fila de cliques, respeito a prefers-reduced-motion.
 */

export const MOTION_DURATION_MS = {
  press: 100,
  fast: 120,
  hover: 150,
  normal: 180,
  indicator: 220,
  medium: 240,
  sidebar: 300,
  slow: 320,
  maxHabitual: 400,
} as const;

export const MOTION_DURATION_S = {
  press: 0.1,
  fast: 0.12,
  hover: 0.15,
  normal: 0.18,
  indicator: 0.22,
  medium: 0.24,
  sidebar: 0.3,
  slow: 0.32,
  maxHabitual: 0.4,
} as const;

export const MOTION_EASING = {
  standard: [0.2, 0, 0, 1] as const,
  out: [0.16, 1, 0.3, 1] as const,
  drawer: [0.32, 0.72, 0, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
} as const;

/** Springs discretas (elasticidade controlada sem bounce exagerado). */
export const MOTION_SPRING = {
  indicator: { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.85 },
  indicatorReduced: { duration: 0.01 },
  sidebar: { type: "spring" as const, stiffness: 320, damping: 34, mass: 0.9 },
  press: { type: "spring" as const, stiffness: 520, damping: 30, mass: 0.6 },
  sheet: { type: "spring" as const, stiffness: 360, damping: 36, mass: 0.9 },
} as const;

export const MOTION_SCALE = {
  press: 0.97,
  subtlePress: 0.985,
  modalEnter: 0.97,
  activeIcon: 1.04,
} as const;

export const MOTION_OPACITY = {
  hidden: 0,
  disabled: 0.45,
  muted: 0.72,
  backdrop: 0.62,
  visible: 1,
} as const;

export const MOTION_TRANSLATE = {
  enterY: 8,
  tooltipX: 6,
  sheetY: 24,
} as const;

export type MotionEffectInventoryItem = {
  id: string;
  concept: string;
  durationMs: number;
  easing: string;
  reducedMotionBehavior: string;
};

export const MOTION_INVENTORY: readonly MotionEffectInventoryItem[] = [
  { id: "01", concept: "Button Press Feedback", durationMs: 100, easing: "scale(0.97) ease-out", reducedMotionBehavior: "Mantém contraste de borda sem escala" },
  { id: "02", concept: "Expandable Cards", durationMs: 240, easing: "cubic-bezier(0.2, 0, 0, 1)", reducedMotionBehavior: "Expansão instantânea" },
  { id: "03", concept: "Active Icon Glow", durationMs: 180, easing: "ease-out", reducedMotionBehavior: "Destaque estático bronze" },
  { id: "04", concept: "Spring Animation", durationMs: 220, easing: "spring(420, 32, 0.85)", reducedMotionBehavior: "Transição instantânea (10ms)" },
  { id: "05", concept: "Mask Reveal", durationMs: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)", reducedMotionBehavior: "Opacidade direta sem clip-path" },
  { id: "06", concept: "Backdrop Dimming", durationMs: 200, easing: "ease-out", reducedMotionBehavior: "Escurecimento imediato" },
  { id: "07", concept: "User-selected Shortcuts", durationMs: 150, easing: "ease-out", reducedMotionBehavior: "Alternância sem animação" },
  { id: "08", concept: "Fitts's Law", durationMs: 100, easing: "alvo >= 44x44px", reducedMotionBehavior: "Alvos preservados" },
  { id: "09", concept: "Hick's Law", durationMs: 180, easing: "grupos progressivos", reducedMotionBehavior: "Agrupamento preservado" },
  { id: "10", concept: "Animation Duration Budget", durationMs: 400, easing: "teto habitual <= 400ms", reducedMotionBehavior: "0.01ms" },
  { id: "11", concept: "Sliding Active Indicator", durationMs: 220, easing: "spring(420, 32)", reducedMotionBehavior: "Troca instantânea" },
  { id: "12", concept: "Bottom Sheet", durationMs: 240, easing: "cubic-bezier(0.32, 0.72, 0, 1)", reducedMotionBehavior: "Abertura direta com foco" },
  { id: "13", concept: "Collapsible Sidebar", durationMs: 300, easing: "cubic-bezier(0.2, 0, 0, 1)", reducedMotionBehavior: "Largura imediata 248px/72px" },
  { id: "14", concept: "Skeleton Loading", durationMs: 900, easing: "opacity pulse", reducedMotionBehavior: "Placeholder estático" },
  { id: "15", concept: "Shared Element Transition", durationMs: 220, easing: "spring(420, 32)", reducedMotionBehavior: "Troca direta" },
  { id: "16", concept: "Toast Notifications", durationMs: 220, easing: "cubic-bezier(0.16, 1, 0.3, 1)", reducedMotionBehavior: "Aparecimento imediato" },
  { id: "17", concept: "Command Palette", durationMs: 180, easing: "cubic-bezier(0.16, 1, 0.3, 1)", reducedMotionBehavior: "Abertura imediata com focus trap" },
  { id: "18", concept: "Staggered Animation", durationMs: 240, easing: "stagger 24ms (cap 120ms)", reducedMotionBehavior: "Renderização simultânea" },
  { id: "19", concept: "Adaptive Header", durationMs: 180, easing: "ease-out", reducedMotionBehavior: "Estado fixo imediato" },
  { id: "20", concept: "Segmented Control", durationMs: 220, easing: "spring(420, 32)", reducedMotionBehavior: "Seleção instantânea" },
] as const;
