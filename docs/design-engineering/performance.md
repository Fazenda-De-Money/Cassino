# Performance & Estabilidade de Layout

- **Metas:** `LCP <= 2500ms`, `CLS <= 0.05`, `TBT <= 200ms`.
- **Zero dependências extras:** reutilização integral de `motion` v15.0.1 e `lucide-react` v1.0.1 já presentes no bundle.
- **Anti-CLS:** dimensões explícitas em imagens/capas, skeletons com mesma altura do conteúdo real, fontes locais WOFF2 com `display: swap`.
- **GPU-only:** `MotionValue` + `transform`/`opacity` sem re-render React por frame.
