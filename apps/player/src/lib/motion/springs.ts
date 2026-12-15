/** NobreBet Motion Design System — Springs canônicas interrompíveis */

export const MOTION_SPRINGS = {
  /** Spring equilibrada padrão (Design Engineering 02) */
  standard: { type: "spring" as const, mass: 0.1, stiffness: 180, damping: 18 },
  /** Indicador ativo deslizante (Sidebar / Floating Dock / Tabs) */
  indicator: { type: "spring" as const, mass: 0.75, stiffness: 380, damping: 30 },
  /** Magnificação magnética por ponteiro preciso */
  magnetic: { type: "spring" as const, mass: 0.1, stiffness: 150, damping: 12 },
  /** Feedback tátil de pressão */
  press: { type: "spring" as const, mass: 0.6, stiffness: 520, damping: 30 },
  /** Drawers, Bottom Sheets e painéis expansíveis */
  overlay: { type: "spring" as const, mass: 0.85, stiffness: 340, damping: 32 },
} as const;
