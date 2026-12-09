# 18 — Gitleaks por escopo

| Escopo | Comando | Hits | Classificação |
|---|---|---|---|
| Commits da integração | `gitleaks git --log-opts=c6b7db0b..HEAD` | 1 | `cd391db6` `security-bff-secret.test.ts:26`: literal legado em asserção de bloqueio (já documentado por A) |
| Árvore rastreada (antes de `cd9202c0`) | `git archive HEAD` → `gitleaks dir` | 24 | 23 constantes de teste/fixtures sintéticas + `docs/integration/pgsoft-h5.md:79` |
| Árvore rastreada (HEAD) | idem | 23 | todos constantes de teste/fixtures (`*_test.go`, `*.test.ts`, `*.fixture.json`, `consumer-lab/src/constants.ts`) |

- `docs/integration/pgsoft-h5.md` continha `DB_PASSWORD` e `API_SECRET` em claro, do ambiente DEV do serviço removido. Os valores foram trocados por placeholder (`cd9202c0`), sem reescrever o histórico → INT-MED-02.
- **Não** se declara `ZERO_LEAKS` global: o histórico mantém 4 `private-key` (`services/pgsoft-h5/server.key`, AUDIT-A-CRIT-004) e os valores do doc. Isso segue o runbook `09-credential-rotation-runbook.md`.
- Sem `git filter-repo` e sem force push.
