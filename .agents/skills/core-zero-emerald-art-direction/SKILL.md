---
name: core-zero-emerald-art-direction
description: Diretriz local da identidade Esmeralda Clássica para revisão e refinamento do CORE_ZERO Player (08C) sem regressão de segurança ou ownership.
---

# CORE_ZERO — Direção Artística Esmeralda Clássica

Baseada nas referências auditadas (`impeccable` Apache-2.0, `taste-skill` MIT, `emilkowalski/skills` MIT, `vercel-labs/agent-skills` e `web-interface-guidelines` MIT), subordinada integralmente às invariantes do projeto.

## 1. Identidade e Materialidade
- Preservar o tema escuro fosco `#181a22` / `#1f222e` / `#222532` com acento esmeralda `#16b364` e ouro discreto `#e5b54d`, mais modo claro AA opcional (`#f6f8fb` / `#0c7c43`).
- Proibido transformar painéis em vidro empilhado (`backdrop-blur`), gradientes neon/roxo, `border-l-4` colorida ou visual de dashboard genérico de engenharia.
- Transparência restrita a scrims direcionais sobre fotos e overlays pontuais de hover/foco com legibilidade `>= 4.5:1`.

## 2. Vitrine, Copy e Anti-Slop Editorial
- Remover jargão técnico de infraestrutura da vitrine principal e manter rotulagem explícita sobre ambiente educacional e créditos fictícios `FCRED`.
- Nunca fabricar métricas de popularidade, jogos extras além de `CATALOG_V1`, promoções, depoimentos, urgência ou near-miss visual.
- Não duplicar filtros equivalentes lado a lado nem repetir atalhos para os mesmos 4 modelos imediatamente abaixo dos cards.

## 3. Composição, Movimento e Acessibilidade
- Mobile-first sem rail lateral nem bottom-nav global; grid responsivo sem deformar imagens (`320–767px`, `768–1023px`, `1024–1179px`, `>= 1180px`).
- Alvos táteis `>= 44x44px`, `tabular-nums` em dados numéricos, skeletons estruturados no formato final e micro-transições `<= 200ms ease-out` anuladas em `prefers-reduced-motion`.

## 4. Ownership e Segurança
- **T3:** Home, Catálogo, Rotas, Design System compartilhado, Desktop header/nav/footer, Backoffice e Integração final.
- **T4:** `MobileDrawer`, `MobileFilterSheet`, `MobileSafeArea`, ajustes touch, formulários mobile, performance interna dos palcos e otimização de assets.
- Nunca enfraquecer CSP (`'unsafe-eval'` proibido em `next.config.*`), cookies host-only (`cz_player_*`/`cz_admin_*`) ou separação `player.localhost` vs `admin.localhost`.
