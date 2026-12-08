# 07 — Relatório de Aceite e QA (Missão 20A)

> Execução verificada exclusivamente em `/home/curto-circuito/Documentos/DEV/core-zero-t01-nextgen` (`127.0.0.1:4120`). Zero deploy remoto, zero alteração de PostgreSQL ou worktrees alheias.

---

## 1. Medições Reais nos 8 Viewports (Playwright + Chromium Headless)

Execução: `node editorial-gallery-20a/tests/verify-editorial-20a.mjs` (0 erros de console, 0 erros HTTP inesperados, 0 imagens quebradas após scroll completo de lazy-loading, `H1 font-style !== italic`, alvos interativos `>= 44 px`).

| Viewport (px) | Overflow X | Header (px) | Hero (px) | Início 1ª Capa (Y) | Colunas (Destaque / Catálogo) |
| --- | ---: | ---: | ---: | ---: | --- |
| `320×640` | `0` | `56` | `196` | `378 px` | `2 / 2` |
| `360×800` | `0` | `56` | `196` | `378 px` | `2 / 2` |
| `390×844` | `0` | `56` | `200` | **`382 px`** (`<= 490 px`) | `3 / 2` |
| `430×932` | `0` | `56` | `200` | `382 px` | `3 / 2` |
| `768×1024` | `0` | `64` | `256` | `478 px` | `4 / 3` |
| `1024×768` | `0` | `66` | `320` | `544 px` | `5 / 4` |
| `1440×900` | `0` | `68` | `340` | `566 px` | `6 / 6` |
| `1920×1080` | `0` | `68` | `340` | `566 px` | `6 / 6` |

---

## 2. Verificações Funcionais e de Segurança Executadas

- **Catálogo real:** `6` destaques + `15` jogos ativos verificados; `Dragão de Jade` ausente na Home e em `/games`, visível exclusivamente na área restrita `/art-audit`.
- **Busca, filtros e ordenação:** busca `"lebre"` com normalização de acentos (`1` resultado); `"dragao"` exibe empty state honesto com limpeza em 1 clique; todas as categorias retornam `>= 1` título; ordenação `Nome A–Z` e `Mais recentes` alterna ordem real.
- **Favoritos e rollback:** botão independente `44×44` alterna `aria-pressed` sem abrir a demo; falha `503` simulada restaura estado anterior e anuncia mensagem na `aria-live`.
- **Navegação & Drawer:** drawer mobile fecha em `Escape` e restaura foco ao botão `[data-action="open-drawer"]`; abrir `/demo/touro-obsidiana` oculta `.bottom-nav` em `390×844` e `Voltar ao catálogo` restaura estado.
- **Central da Conta:** todas as 7 seções + Notificações navegadas; `Movimento reduzido` aplica `[data-reduced-motion="true"]` em tempo real; `Sair` e reentrada sintética funcionais.
- **Anti-IA P0 (`T01..T05`):** grep em `editorial-gallery-20a/public` -> `ANTI_IA_P0_CSS_OK` (0 ocorrências).
- **Banco e Go SDK:** `git diff d349964 -- migrations/ internal/ cmd/ scripts/db/ deploy/ sql/ api/ go.mod go.sum` -> **0 linhas**; `go test -count=1 ./internal/auth/... ./internal/domain/... ./internal/telemetry/...` -> **PASS**.
- **Evidências visuais inspecionadas:** capturas em `.runtime-nextgen/mission-20a-evidence/screenshots/` e vídeo `.runtime-nextgen/mission-20a-evidence/videos/navigation-editorial-20a.webm`.

---

## 3. Itens `NOT_TESTED` / `BLOCKED` (Sem Maquiagem)

| Item | Status | Motivo / Ação futura |
| --- | --- | --- |
| Derivados `.avif` das capas | `NOT_TESTED` (opcional) | Pillow instalado não possui codec `avif` (`avif: False`); gerados derivados `.webp` (`240/480/768`) validados. |
| Lighthouse no Player Next.js canônico | `NOT_TESTED` | Escopo 20A roda na prova isolada T1 (`editorial-gallery-20a/`); Lighthouse completo ocorrerá no T3 após integração da 19C. |
| Disponibilidade jurídica `Esmeralda Bet` | `BLOCKED` (fora de código) | Não verificada em bases de marcas; uso restrito à homologação privada sintética. |
| Implementação jogável `Dragão de Jade` | `BLOCKED` (`CONCEPTUAL_PENDING_T4`) | Sem engine ou rota confirmada no T3/T4; mantido bloqueado fora do catálogo ativo. |
