# 08 — Serviços bloqueados e isolamento administrativo

| Controle | Evidência |
|---|---|
| `services/pgsoft-h5` removido; não executado | árvore + `git ls-files` = 0 |
| `/api/pg/launch` = 410 | BLK-02 |
| `/jogos/pg` = "Indisponível", sem iframe | E2E-22, `screenshots/21-rota-bloqueada-pgsoft.png` |
| Arcade Crash desativado (`crash_*` = 410) | BLK-01, `screenshots/23-crash-isolado.png` |
| Player `/admin`, `/api/admin/risk`, `/api/admin/risk/config` = 404 | ADM-*, E2E-23 |
| `defaultLocalPinHint` ausente | removido por A (`a9fe6581`) |
| Admin exige MFA; TOTP inválido → 401; replay → 401 | BO-02..04b, E2E-16 |
| Jogador recusado no Backoffice | BO-09, E2E-15 |
| Cookie de Player no admin → 401; token de admin no Player → 401 | BO-07, BO-08 |
| `/design-lab` = 404 em produção (novo) | `b0feef0c`, E2E-24 |

- Os 10 JPGs `public/art/pg/*.jpg` continuam rastreados (herdados da base). Risco de licença registrado para A e o jurídico; eles não aparecem em rotas ativas.
