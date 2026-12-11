# 11 — Gates estáticos (HEAD `ca5ecf7c`)

| Gate | Resultado |
|---|---|
| player_typecheck | 0 erros |
| player_lint | 0 erros / 50 avisos |
| player_vitest | 56 arquivos / 210 testes OK |
| player_build | OK |
| backoffice_typecheck | OK |
| backoffice_lint | 0 erros / 11 avisos |
| backoffice_vitest | 14 arquivos / 60 OK / 3 skipped (live) |
| backoffice_build | OK |
| backoffice_live_fc | 3/3 OK contra FC 18540 |
| fc_go_vet | 0 |
| fc_go_test_race | 9 pacotes OK, 0 races |
| ge_go_vet | 0 |
| ge_go_test_race | 16 pacotes OK |

Logs em `evidence/` (`player-*.log`, `bo-*.log`, `fc-*.log`, `ge-*.log`).

- O build do Player é de `872b7494`; depois disso só mudaram FC e docs.
- `bundle-secrets` passa após o build (0 segredos no `.next/static`).
