# 04 — Estratégia de merge e conflitos

1. `git merge --no-ff --no-commit e1347134` sobre `b66d913a`.
2. Revisão arquivo a arquivo dos 160 arquivos alterados (+3699/−3094) antes do commit `7ca9dc88`.
3. Nenhum `--ours`/`--theirs`; nenhum arquivo removido por A foi reintroduzido.

| Verificação pós-merge | Resultado |
|---|---|
| `services/pgsoft-h5/**` | 0 arquivos |
| `apps/player/src/app/admin`, `api/admin` | ausentes (GET = 404) |
| `/api/pg/launch` | 410 `PGSOFT_SERVICE_QUARANTINED` |
| `crash_start`/`crash_settle` | 410 `ARCADE_CRASH_ISOLATED` |
| Chaves privadas na árvore | 0 |

Matriz completa com resolução por linha: `integration-conflicts.json` (16 entradas de A + PR #64).
O commit de merge excede 500 linhas por natureza (incorpora 25 commits já revisados por B) e está documentado à parte em `commit-manifest.json`.
