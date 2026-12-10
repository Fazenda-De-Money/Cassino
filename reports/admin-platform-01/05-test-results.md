# Resultados de testes

| Suíte | Resultado |
|---|---|
| Backoffice Vitest (18 arquivos) | **86 passed, 3 skipped** (FC ao vivo), 0 falhas |
| Player Vitest (62 arquivos) | **227 passed**, 0 falhas (inclui `bundle-secrets` após build) |
| `tsc --noEmit` Backoffice / Player | limpos |
| ESLint Backoffice / Player | 0 erros (avisos `no-img-element` pré-existentes em `ShellA`) |
| `next build` Backoffice / Player | ok |
| **Full-stack Playwright (Chrome) na stack :4022/:4023** — `scripts/e2e.mjs` | **26/26 PASS** (`evidence/e2e-fullstack.json`) |

## Novos testes de integração (sem mocks de persistência: SQLite real, login real com TOTP)
- `cms-workflow.test.ts` (7): ciclo completo maker/checker com `admin.one`/`admin.two`, agendamento, validação (HTML/script/promoção/link externo/marca), 7 uploads inválidos rejeitados e auditados, fail-closed (support 403, analista read 200/create 403, anônimo 401), órfãos, allowlist = catálogo.
- `analytics-pipeline.test.ts` (5): campos sensíveis rejeitados, dedup, agregação idempotente, k<5, fuso, retenção, CSV-injection, autorização.
- Player `cms-published-content.test.ts` (4): URLs só same-origin, descarte de marcação/link externo/imagem sem variante, contrato desconhecido, fallback (CMS fora, 503, sem segredo).

## Full-stack (UI real, stack descartável, identidades sintéticas)
| ID | Verificação |
|---|---|
| AP-01 | upload com resolução insuficiente rejeitado no servidor |
| AP-02 | preview desktop/mobile |
| AP-03 | rascunho persistido no PAM |
| AP-04 | **rascunho nunca aparece no Player** |
| AP-05 | autor não aprova a própria versão (403) |
| AP-06/07/08 | publicação aparece na home SSR; imagem via proxy same-origin; carrega no navegador |
| AP-09 | mobile usa variante 390/768 |
| AP-10/11 | v1 segue no ar durante rascunho v2; v2 publicada substitui v1 |
| AP-12/13 | trilha auditada (identidade, ação, justificativa); v1 arquivada, não apagada |
| AP-14/15 | rollback = nova versão v3 ← v1, não altera o Player até publicar |
| AP-16 | **persistência após reinício** do Backoffice |
| AP-17 | sem permissão → 403 (CMS e exportação) |
| AP-18/19 | eventos do Player coletados, dedup, agregados; erros HTTP/navegação |
| AP-20 | monitoramento dos 7 serviços sem expor endpoints |
| AP-21/22 | CSV exportado e auditado (`REPORT_EXPORTED`) |
| AP-23/24 | **CMS fora do ar**: home e /ajuda 200 com fallback estático |
| AP-25/26 | revalidação recusa segredo inválido; proxy recusa ID/largura fora do contrato |

Duas falhas reais encontradas e corrigidas durante a verificação: série de disponibilidade sem amostras (`46ef4b9f`) e página pré-renderizada sem tag não invalidada na publicação (`725cec8c`). A suíte foi reexecutada do zero (stack reinicializada) após cada correção.

Vídeo: `videos/01-cms-banner-publicacao-versao-historico-analytics.webm` (criar banner → rascunho → aprovar → publicar → Player → nova versão → histórico/diff → rollback → analytics → relatório/CSV). Capturas: `screenshots/01…12`.
