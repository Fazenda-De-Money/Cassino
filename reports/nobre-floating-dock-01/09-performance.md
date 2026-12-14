# 09 — Performance e Impacto no Bundle

- **Zero novas dependências:** reutiliza `motion` `^15.0.1` e `lucide-react` `^1.0.1` já presentes em `apps/player/package.json`.
- **GPU Compositor-only:** magnificação e indicador ativo operam via `MotionValue` + `transform` / `opacity` sem re-renderizar o React a cada movimento de mouse.
- **CSP e SSR:** 100% compatível com SSR Next.js 16.5.1 e CSP com nonce (`bundle-secrets.test.ts` e `csp-and-sdk-integrity-07d.test.ts` aprovados).
- **Blur controlado:** `backdrop-filter: blur(12px)` restrito exclusivamente à cápsula de `70px` (nunca em tela cheia).
