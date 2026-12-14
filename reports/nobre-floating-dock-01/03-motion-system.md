# 03 — Sistema de Animações (`dock-motion-config.ts`)

- **Durações canônicas:** `fast: 100ms`, `normal: 180ms`, `medium: 240ms`, `slow: 320ms`, teto habitual `400ms`.
- **Magnetic Magnification (mouse):** `baseIconPx: 24`, `maxIconPx: 36`, `distancePx: 100`, spring `{ mass: 0.1, stiffness: 150, damping: 12 }`.
- **Touch Magnification (mobile):** `pressScale: 0.94`, `temporaryMagnification: 1.20` (220ms), `activeScale: 1.12`.
- **Sliding Active Indicator:** único elemento compartilhado via `layoutId` com spring `{ stiffness: 380, damping: 30, mass: 0.75 }` — interrompível em cliques rápidos consecutivos sem enfileiramento.
- **Reduced Motion:** `duration: 0.01`, desativa magnificação elástica, pulso e halo mantendo 100% dos estados ativos.
