# Verificação de Bundles & Matriz de Recuperação — `CORE_ZERO`

| Terminal | Bundle | Data | Perm | SHA-256 | Verify | Refs | Faltantes vs HEAD | Sensível? | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | `/home/curto-circuito/Documentos/DEV/core-zero-financial-core/.runtime/bundles/terminal-01-mission-06a.bundle` | 2026-12-03T20:32:11Z | `0o664` | `63faacc8025f...` | OK | 10 | 0 | SIM | Íntegro |
| T1 | `/home/curto-circuito/Documentos/DEV/core-zero-financial-core/.runtime/bundles/terminal-01-mission-07c.bundle` | 2026-12-03T21:47:52Z | `0o664` | `ea639f66fe0a...` | OK | 16 | 0 | SIM | Íntegro |
| T2 | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/bundles/terminal-02-mission-06c.bundle` | 2026-12-03T20:52:44Z | `0o664` | `9fc0ee03e630...` | OK | 13 | 70 | SIM | DEFASADO |
| T2 | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/bundles/terminal-02-mission-07b.bundle` | 2026-12-03T21:20:59Z | `0o664` | `5853de55ceb5...` | OK | 22 | 48 | SIM | DEFASADO |
| T2 | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/bundles/terminal-02-mission-09b.bundle` | 2026-12-03T22:34:29Z | `0o664` | `ceeaf411494f...` | OK | 36 | 0 | SIM | Íntegro |
| T3 | `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup-08a.bundle` | 2026-12-03T22:21:16Z | `0o664` | `fa9fe33a2f16...` | OK | 32 | 15 | SIM | DEFASADO |
| T3 | `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup.bundle` | 2026-12-03T21:05:18Z | `0o664` | `a12431200cf4...` | OK | 17 | 56 | SIM | DEFASADO |
| T4 | `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission06d.bundle` | 2026-12-03T21:06:07Z | `0o664` | `8042e32b7a58...` | OK | 18 | 67 | NÃO | DEFASADO |
| T4 | `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission08b.bundle` | 2026-12-03T22:12:41Z | `0o664` | `4046f49557c5...` | OK | 32 | 25 | NÃO | DEFASADO |

## Matriz de Recuperação por Terminal

| Terminal | Bundle Mais Recente | Íntegro? | Em dia c/ HEAD? | Faltantes | Recomendação |
| --- | --- | --- | --- | --- | --- |
| T1 | `/home/curto-circuito/Documentos/DEV/core-zero-financial-core/.runtime/bundles/terminal-01-mission-07c.bundle` | SIM | SIM | 0 | Atualizado em relação ao HEAD. Restringir permissões locais do bundle com chmod 0600 e não incluir em artefatos públicos. |
| T2 | `/home/curto-circuito/Documentos/DEV/core-zero-t02-game-engine/reports/bundles/terminal-02-mission-09b.bundle` | SIM | SIM | 0 | Atualizado em relação ao HEAD. Restringir permissões locais do bundle com chmod 0600 e não incluir em artefatos públicos. |
| T3 | `/home/curto-circuito/Documentos/DEV/core-zero-t03-backup-08a.bundle` | SIM | NÃO | 15 | Defasado em 15 commit(s) frente ao HEAD atual; gerar novo snapshot bundle. Restringir permissões locais do bundle com chmod 0600 e não incluir em artefatos públicos. |
| T4 | `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission08b.bundle` | SIM | NÃO | 25 | Defasado em 25 commit(s) frente ao HEAD atual; gerar novo snapshot bundle. Manter bundle isolado fora do tree de publicação. |
