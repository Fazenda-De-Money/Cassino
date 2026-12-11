# 09 — Disponibilidade de jogos

| Métrica | Esperado (B) | Medido no HEAD integrado |
|---|---|---|
| Demos autorizadas no catálogo ativo | 15 | **15** (todas abrem, voltam ao catálogo, 0 erros, 0 5xx, sem texto de dinheiro real) |
| Títulos bloqueados (6 arcade com licença pendente + Trajetória Crash) | 7 | **7** fora do catálogo; rota direta mostra aviso, sem iframe nem botão de jogar |
| PG Soft (10 títulos legado) em quarentena | 10 | `/jogos/pg` indisponível; `POST /api/pg/launch` → 410 |
| Iframes quebrados | 0 | **0** (assets `/arcade/*/index.html` → 404; `/api/play/arcade` → 403 sem sessão) |
| Arcade Crash reativado | não | não (`crash_start` → 410) |
| Títulos bloqueados no HTML SSR do catálogo | 0 | 0 |

- **Reconciliação Player × Backoffice:** as 15 rotas do runtime do Player são exatamente as 15 linhas `AVAILABLE_DEMO` de `apps/backoffice/src/app/backoffice/catalog/page.tsx`. As 8 linhas restantes do admin são 6 `LICENSE_BLOCKED` + 2 `SECURITY_BLOCKED` (crash, pacote PG Soft) e coincidem com os bloqueios do Player. Nenhum título bloqueado aparece como disponível.
- `QuarantinedDemoNotice` e `useGameReturnHref()` foram preservados (retorno canônico provado em 15/15 + E2E-19/20/21).
- **Evidências:** `evidence/game-inventory-runtime.json` e `evidence/blocked-routes.json`.
