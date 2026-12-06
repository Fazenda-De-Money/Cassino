---
name: core-zero-visual-qa
description: Auditoria objetiva mobile-first, acessibilidade WCAG 2.1 AA, CSP runtime, ativos e performance do CORE_ZERO.
---
# CORE_ZERO Visual QA

## Objetivo
Validar objetivamente qualidade visual, acessibilidade, performance de laboratório e conformidade CSP antes de qualquer entrega local ou handoff ao T3.

## Quando utilizar
Em toda revisão pré-PR, após refinos de UI, otimização de imagens ou ajustes de performance nos palcos.

## Regras obrigatórias
- **Medição real antes de afirmar:** Nunca declarar meta cumprida sem rodar o comando após a última edição. Diferenciar sempre métricas de **Lab** (Lighthouse/Playwright) de **Field/RUM** (`web-vitals` futuro).
- **Transparência de ambiente:** Caso não exista hardware físico conectado via `adb` ou WebKit local offline, registrar explicitamente `MOBILE_PHYSICAL_DEVICE = NOT_VALIDATED` e `PLAYWRIGHT_WEBKIT = UNAVAILABLE_OFFLINE`.
- **11 viewports obrigatórios:** `320x568`, `360x640`, `360x800`, `375x812`, `390x844`, `393x852`, `412x915`, `430x932`, `768x1024`, `1024x768`, `844x390` com `0px` overflow horizontal.
- **Alvos e legibilidade:** Controles `>= 44px` (`>= 48px` nos primários mobile), textos de pior caso (`break-ui`), dark + light `axe-core` WCAG 2.1 AA com `0` violações.
- **Segurança & CSP:** `0` violações `securitypolicyviolation` em runtime, zero `'unsafe-eval'` global, zero CDN externa, Semgrep offline com `0 findings`.

## Exemplos
- Medir `rAF` FPS/frame time separado da gravação de vídeo/screencast para não contaminar resultados.
- Capturar screenshots `before/` e `after/` em `docs/<ciclo>/screenshots/` e inspecioná-los visualmente.

## Erros comuns
- Assumir que Chromium emulado equivale a iPhone físico.
- Esquecer de validar `:active`/sticky hover em contexto com `hasTouch: true`.
- Fazer lazy loading no elemento LCP (`loading="lazy"` no Hero).

## Critérios de aceite
- `0` falhas Playwright (`08D.1` + regressões `07D`/`06D`/`05D`/`mobile-shell`), `0` violações `axe-core` dark/light, `0` violações CSP e `0` achados Semgrep.

## Checklist
- [ ] 11 resoluções testadas com `0px` overflow e alvos `>= 44px`/`48px`?
- [ ] Dark/Light AA validado via `axe-core` após transição?
- [ ] `LCP`, `CLS`, `TBT`, `FPS`, `layoutCountDelta` e peso de assets medidos?
- [ ] `activeResourcesAfterUnmount === 0` e `0` `securitypolicyviolation`?

## Proveniência das referências
- `pbakaus/impeccable` (`reference/{critique,audit,polish,craft-floor}.md`, commit `63469aab28`, `Apache-2.0`).
- `vercel-labs/web-interface-guidelines` (`AGENTS.md`, `command.md`, commit `434b7f9136`, `MIT`).
- `emilkowalski/skills` (`skills/break-ui/SKILL.md`, `CATALOG.md`, commit `f2a50de0df`, `MIT`).
