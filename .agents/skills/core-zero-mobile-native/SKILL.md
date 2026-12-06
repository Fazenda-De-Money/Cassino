---
name: core-zero-mobile-native
description: Padrões Mobile First e sensação de app nativo para o Player web Esmeralda Clássica (70% mobile, React 19 + Next.js 16 + Tailwind v4).
---
# CORE_ZERO Mobile Native

## Objetivo
Eliminar sinais de "site no navegador" em Android Chrome e iOS Safari mantendo uma única aplicação web responsiva com identidade **Esmeralda Clássica**.

## Quando utilizar
Ao criar ou revisar telas mobile/tablet (`< 1024px`), headers, drawers, bottom sheets, carrosséis, formulários e controles de palco.

## Regras obrigatórias
- **Hierarquia:** As políticas permanentes do CORE_ZERO (`LOCAL_ONLY`, `REAL_MONEY_ENABLED = FALSE`, `CATALOG_V1/PRESENTATION_V1 FROZEN`, CSP sem `'unsafe-eval'`) prevalecem sobre qualquer referência.
- **Viewport e zoom:** Usar `width: device-width`, `initialScale: 1`, `viewportFit: cover` e `themeColor`; **nunca** definir `user-scalable=no` ou `maximum-scale=1`.
- **Altura e safe areas:** Preferir `100dvh` (`min-h-[100dvh]`) no lugar de `100vh`/`min-h-screen`; aplicar `env(safe-area-inset-*)` e compactação em landscape curto (`orientation: landscape and max-height: 450px`).
- **Inputs sem autozoom iOS:** Todo `<input>`, `<select>` e `<textarea>` deve ter `font-size >= 16px` (`text-base`), `autoComplete` semântico, `inputMode` adequado e `scroll-margin-bottom` contra teclado virtual.
- **Toque e seleção:** Alvos mínimos `44×44px` (`48px` em controles primários mobile), `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation` em botões/links, `touch-action: pan-x; overscroll-behavior-x: contain` em trilhos horizontais, e `:hover` restrito a `@media (hover: hover) and (pointer: fine)`. Nunca bloquear `user-select` em textos copiáveis (desfechos, IDs de rodada, código).
- **Modais e scroll lock:** Usar `inert` + focus trap + retorno de foco garantido ao fechar e `overscroll-behavior: contain`/`none` no body travado.

## Exemplos
- **Input acessível mobile:** `<input className="min-h-12 text-base touch-manipulation scroll-mb-24" inputMode="numeric" />`.
- **Hover seguro no card:** `.cz-card:hover` dentro de `@media (hover: hover) and (pointer: fine)`, e `.cz-touch:active { transform: scale(0.97); }` no toque.

## Erros comuns
- Usar `text-sm` (`14px`) em formulários (força zoom no Safari iOS).
- Aplicar `group-hover:` em overlay de card sem media query de hover (fica preso após toque).
- Travar `user-select: none` em áreas inteiras ocultando IDs de verificação.

## Critérios de aceite
- `0px` de overflow horizontal nas 11 resoluções (`320x568`..`1024x768` e `844x390`).
- Todos os inputs com `getComputedStyle(el).fontSize >= 16px` e primários `>= 48px`.

## Checklist
- [ ] Viewport com `viewport-fit=cover` e zoom liberado?
- [ ] Inputs `>= 16px` com `autoComplete` e `scroll-margin-bottom`?
- [ ] Hover isolado em `@media (hover: hover)` e `:active` imediato?
- [ ] Textos copiáveis selecionáveis e foco restaurado ao fechar drawer/sheet?

## Proveniência das referências
- `emilkowalski/skills` (`skills/mobile-native/SKILL.md`, commit `f2a50de0df`, `MIT`).
- `vercel-labs/web-interface-guidelines` (`AGENTS.md`, `command.md`, commit `434b7f9136`, `MIT`).
- `pbakaus/impeccable` (`reference/adapt.md`, commit `63469aab28`, `Apache-2.0`).
