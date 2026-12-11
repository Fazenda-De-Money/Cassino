# Auditoria de Responsividade e Acessibilidade (`TB-MED-003`)

## Correções Aplicadas (`Commit 5546e795`)

1. **`apps/player/src/design-lab/shared/ui.tsx` (`GameCard`)**:
   - Removido `aria-label` divergente do `<button>` e `aria-hidden` da legenda; inserido texto acessível consistente (`sr-only` quando `embeddedTitle` é `true` + `" — abrir ficha"`), eliminando todas as 10 violações `serious` (`label-content-name-mismatch`).
2. **`apps/player/src/design-lab/a/a.css`**:
   - Elevados para `min-height: 44px` (e `44x44` nos controles de slider/ícone): `.pa-nav-link`, `.pa-subnav .pa-nav-link`, `.pa-search`, `.pa-chips a`, `.pa-filter`, `.pa-hero-arrow`, `.pa-hero-dot`, `.pa-auth-back`, `.pa-auth-cta`.
3. **`apps/player/src/components/arcade/ArcadeGameFrame.tsx` (`Commit 34ca2a18`)**:
   - Botões do header de jogo (`Voltar` e `Reiniciar`) ampliados de `min-h-8` (32px) para `min-h-11` (44px).
4. **Inline Link em `/design-lab/preloader` (`Commit 110b53cc`)**:
   - Adicionado `underline` no link em bloco de texto para eliminar violação `link-in-text-block`.

## Medição Playwright + `@axe-core/playwright` (10 Viewports)

| Viewport | Rota | Overflow (px) | Violações Critical/Serious | Único elemento < 44px detectado |
|---|---|---|---|---|
| `320x568` | `/` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `360x800` | `/catalog` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `390x844` | `/` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `430x932` | `/account` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `768x1024` | `/` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `1024x768` | `/catalog` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `1366x768` | `/` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `1440x900` | `/` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `1920x1080` | `/catalog` | `0` | `0` | `.pa-skip` (`43px`, skip-link off-screen) |
| `390x844` | `/login` | `0` | `0` | `0` |
