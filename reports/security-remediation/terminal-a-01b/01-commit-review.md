# 01 — Revisão Individual dos Commits (`origin/main @ c6b7db0b .. 00865dcc`)

- **Escopo revisado:** 25 commits (15 da `SECURITY-01` + 10 novos commits da `SECURITY-01B` até `00865dcc`), inspecionados via `git log --shortstat`, inspeção de código vivo e reauditoria independente (`5415037b`).
- **Teto por commit próprio:** commits de remoção em massa de legado `services/pgsoft-h5` e `/admin` foram particionados de forma coerente sem estados executáveis inseguros; todos os commits novos de código em `01B` têm entre **43 e 359 linhas**.

## 1. Commits da Baseline `SECURITY-01` (`c9384c0d` .. `2fcaec8a`)

| Hash | Resumo / Escopo | Stat (`+/-`) | Achados / Reauditoria |
| --- | --- | --- | --- |
| `c9384c0d` | Quarentena `services/pgsoft-h5` e `410` launch | `+102/-150` | Coberto depois pela remoção total em `320b5df4..b031728b` |
| `cd391db6` | Remove `server.key` e fallback BFF hardcoded | `+53/-96` | Histórico Git anterior preserva chaves (`2aeca27f`, `48ba2a76`) |
| `a9fe6581` | Remove `/api/admin/risk` e PIN hint | `+38/-98` | `/api/admin/risk` = `404` |
| `daedc088` | Remove página `/admin` do Player | `+0/-504` | Deleção pura de página administrativa no app público (`404`) |
| `d2fcfa37` | Isola Crash demo (`crashPointX100`) com `410` | `+79/-400` | Residual `cashedOutAtX100` limpo depois em `00865dcc` |
| `47c2aea5` | Exige sessão e Origin nas rotas Play/Lab/Stake | `+238/-25` | Reforçado com double-submit CSRF em `c7207430` e `00865dcc` |
| `aab6b5fc` | PAM 12+ chars, outbox redacted, TOTP fail-closed, `nbf` | `+131/-18` | Política ajustada para NIST SP 800-63B em `c7207430` |
| `06c82c3e` | FC rejeita `X-API-Key` + `Authorization` juntos | `+15/-2` | Reforçado contra múltiplos headers em `00865dcc` |
| `64eb56ca` | Bloqueia `RolePlayer` em capture/release escrow | `+27/-7` | Verificado HTTP `403` no live stack |
| `c28c7b3d` | Propaga ator explícito nas txs Financial Core | `+300/-41` | Bug residual de `Actor{}` vazio encontrado e fechado em `e3181578` |
| `500572ab` | Migration `000010` RLS + fix `G115` `pool.go` | `+348/-11` | Passou em testes reais PG 17.12 |
| `870b359a` | Dockerfiles, `compose.staging.yml`, CSP/HSTS, guarda `pool.go` | `+127/-8` | Bug anti-SSRF Docker descoberto pelo revisor e corrigido em `89bc5f94` |
| `7541814b` | `zod@^4.6.7`, `x/crypto@v0.61.0`, Semgrep rules | `+63/-24` | `0` vulns HIGH/CRIT em `npm`/`pnpm audit` e `govulncheck` |
| `93313559` | Relatórios `terminal-a` (`00..14`) | `+355/-0` | Complementado por `terminal-a-01b/` |
| `2fcaec8a` | `findings-remediation.json` (44 itens) | `+51/-0` | Substituído por `findings-final.json` (status corrigidos sem inflação) |

## 2. Commits da Missão `SECURITY-01B` (`320b5df4` .. `00865dcc`)

| Hash | Escopo | Stat (`+/-`) | Validação |
| --- | --- | --- | --- |
| `320b5df4` | Remove runtime/SQL/lockfiles `services/pgsoft-h5` | `+0/-20421` (42 arq.) | Remoção pura sem import residual |
| `043c5376` | Remove paytables JSON/TS `services/pgsoft-h5/src/jsons` | `+0/-74395` (46 arq.) | Remoção pura de fixtures estáticas |
| `b031728b` | Remove bundles públicos `services/pgsoft-h5/src/public` | `+0/-5270` (2188 arq.) | `git ls-files services/pgsoft-h5` vazio |
| `d587064a` | `migrate -action=rotate-passwords` + testes PG 17.12 | `+356/-3` (359 total) | `go test -race ./migrations ./cmd/migrate ./internal/db` PASS |
| `7921f259` | Testes completude `pg_dump`/`pg_restore` 12 tabelas `FORCE RLS` | `+248/-96` (344 total) | `go test -race -v ./migrations` PASS |
| `e3181578` | Remove promoção implícita `api`/`system` em `normalizeActor` | `+186/-104` (290 total) | `go test -race ./...` PASS em todas as suítes Go |
| `c7207430` | Double-submit CSRF + `Sec-Fetch-Site` + NIST SP 800-63B | `+136/-57` (193 total) | Backoffice `13/13` e Player `50/50` PASS |
| `24133605` | SQLite `0600`, risk config imutável, `/api/catalog/integrity`, contrato saldo | `+321/-3` (324 total) | Backoffice `14/14`, Player `52/52`, Live + Chrome CSP PASS |
| `89bc5f94` | `PAM_ALLOWED_INTERNAL_HOSTS` e env allowlist no `compose.staging.yml` | `+42/-1` (43 total) | Backoffice `14/14` (`60` passed), reauditoria `5415037b` PASS |
| `00865dcc` | Mines `ownerId` IDOR fix, CSRF POC/Lab, `cashedOutAtX100` cleanup, FC headers dup | `+133/-25` (158 total) | Go `-race`, Player `52/52` (`185`), Semgrep `0` crash leak, `5415037b` PASS |
