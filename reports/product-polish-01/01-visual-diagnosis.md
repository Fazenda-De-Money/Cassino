# 01 — Diagnóstico Visual ANTES e Escopo (`23` Rotas, `8` Viewports)

- **Evidência ANTES:** Chrome headless real via Playwright contra `http://127.0.0.1:4422` (Player) e `https://127.0.0.1:4423` (Backoffice mTLS).
- **Viewports avaliados:** `1920×1080`, `1440×900`, `1366×768`, `768×1024`, `320×568`, `360×800`, `390×844`, `430×932`.

## 1. Achados Objetivos ANTES (`visual-before.json`)

| Categoria | Quantidade ANTES | Arquivos / Rotas Afetadas |
|---|---:|---|
| Inputs `< 16 px` (`fontSize` `14–15 px`) | `58` verificações | Busca Player (`15 px`), filtro catálogo (`15 px`), busca suporte (`14 px`), auth pill (`14 px`), Backoffice `Input`/`Select`/`Textarea` (`14 px`) |
| Controles com alvo `< 40 px` | `9` verificações | Botão `Entrar` em `/register` (`35 px` largura), link `Abrir novo chamado de suporte` (`30 px` altura), link `Baixar` no Backoffice (`26 px` altura) |
| Violação `axe-core` `serious` | `1` | `scrollable-region-focusable` na tabela Matriz RBAC de `/backoffice/permissions` (`390×844`) |
| Termos técnicos expostos na UI | `3` páginas + suporte | `NO_DATA` e `< k` em `/backoffice/reports`; `CLEAN`/`INFECTED`/`PENDING_SCAN` no detalhe de anexos e trilha de status |
| Ergonomia mobile/desktop | `4` pontos | Menu lateral Backoffice com `16` itens planos sem grupos e sem scrim/`Escape`; ausência de tabs horizontais em Minha Conta mobile; preview CMS apenas em banner/marca |

## 2. Resultado DEPOIS (`visual-after.json`)

- `overflowIssues`: **`0`** | `smallInputsIssues`: **`0`** | `smallTargetsIssues`: **`0`** | `axeCriticalOrSeriousTotal`: **`0`** | `techTermsExposedPages`: **`0`** | `hydrationErrorsCount`: **`0`** | `pageErrorsCount`: **`0`**.
