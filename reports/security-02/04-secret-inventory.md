# 04 — Inventário Definitivo de Segredos (`Gitleaks 8.30.1`)

Nenhum valor literal de chave, token ou senha foi impresso ou copiado neste documento. Classificação baseada nas execuções com `--redact` sobre `CODE_HEAD = 0faae93a0067561f81c681709b4a1f285236269b`.

## 1. Resumo dos 6 Escopos Auditados

| Escopo | Comando / Alvo | Ocorrências | Classificação |
| --- | --- | --- | --- |
| 1. `INTEGRATION_TO_SEC02_DIFF` | `gitleaks git --log-opts="f5c91e94..0faae93a" --redact` | **0** | Limpo (`9` commits auditados) |
| 2. `SEC01_TO_SEC02_DIFF` | `gitleaks git --log-opts="b66d913a..0faae93a" --redact` | **0** | Limpo (`cd391db6` já havia removido chaves anteriores) |
| 3. `TRACKED_FILES` | `git archive HEAD` + `gitleaks detect --no-git` (`56.16 MB`) | **23** | `SYNTHETIC_TEST_ONLY` (13) e `FALSE_POSITIVE_CONFIRMED` (10 digests/seeds em fixtures) |
| 4. `BUILD_ARTIFACTS` (`.next`) | `apps/player/.next` (`132.62 MB`) + `apps/backoffice/.next` (`81.15 MB`) | **19 + 8** | `FALSE_POSITIVE_CONFIRMED` (11 `animationKey` em JS chunks + 16 chaves de build/preview geradas pelo Next.js) |
| 5. `WORKING_TREE` (`.`) | `gitleaks detect --no-git --source .` (`236.25 MB`) | **42** | Soma de `23` tracked + `19` artefatos de build em `apps/player/.next` |
| 6. `ALL_AUTHORIZED_REFS` | `gitleaks git --redact` (`2.356` commits, `123.71 MB`) | **125** | Inclui ocorrências históricas em `services/pgsoft-h5` e `docs/integration/pgsoft-h5.md` (`CONTAINED` / `HISTORICAL_SECRET`) |

## 2. Reclassificação das 23 Ocorrências em `TRACKED_FILES`
- **Testes unitários/integração sintéticos (`13` ocorrências `SYNTHETIC_TEST_ONLY`):**
  - `apps/backoffice/tests/integration/isolation-06c.test.ts:220` (`generic-api-key`)
  - `apps/player/tests/unit/security-bff-secret.test.ts:26`
  - `internal/auth/jwt_test.go:200`, `internal/integration/harness_test.go:86`, `internal/integration/auth_isolation_live_test.go:90`
  - `services/financial-core/internal/auth/rotation_test.go:15`, `token_test.go:12,137,168`, `hardened_auth_integration_test.go:73,247`
  - Nota: todos os valores nos arquivos acima são constantes artificiais de teste em Go/Vitest e não dão acesso a nenhum serviço real.
- **Fixtures/hashes/seeds sintéticos (`10` ocorrências `FALSE_POSITIVE_CONFIRMED`):**
  - `apps/player/src/lib/presentation/fixtures/slots-{double-cherry-win,no-win-loss}.fixture.json:65`
  - `consumer-lab/fixtures/positive/slots-triple-seven-reduced-motion.fixture.json:65` e `consumer-lab/src/constants.ts:130`
  - `contracts/presentation-fixtures/slots-{no-win-loss,double-cherry-win}.fixture.json:65`
  - `contracts/projector-fixtures/{normal-slots-triple-bell-win,reduced-motion-slots-instant-fade}.fixture.json:70`
  - `labs/t05-external-game-lab/public/games/fortune-tiger/scenes.mjs:59`
  - `services/financial-core/docs/research/01c-7bet-game-architecture/contracts/catalog-fixtures/valid/{slots_3x1,catalog-all-4-models}.valid.json` e `services/financial-core/fixtures/integration/game-engine-two-phase.json:10`.

## 3. Segredos Históricos e Documento PG Soft (`CONTAINED`)
- **NÃO é declarado `ZERO_LEAKS` global**, porque o histórico Git preservado (`git filter-repo` proibido pela governança) retém:
  1. `services/pgsoft-h5/server.key` e `services/pgsoft-h5/src/server.key` nos commits `48ba2a76` e `2aeca27f` (`private-key`): serviço e diretório **removidos da árvore ativa** e fora do runtime, mas as chaves continuam em commits antigos. Status: `HISTORICAL_SECRET` / `CONTAINED` (rotação/descarte definitivo de qualquer par de chaves equivalente exigido pelo responsável pelo domínio/infra caso reutilizado externamente).
  2. `docs/integration/pgsoft-h5.md`: credenciais antigas de DEV removidas da árvore em `cd9202c0` e `-pminhasenhapg` removido na linha 87 em `6f174a20` (`CONTAINED_IN_HEAD_HISTORICAL_RETAINED`). Tratar credenciais antigas de MySQL/PGSoft DEV como comprometidas caso alguma cópia de banco exista fora do ambiente descartado.
  3. Bundles históricos de `services/pgsoft-h5/src/public/**` em `2aeca27f` e `866ca881`: removidos da árvore ativa.

## 4. Verificação de Bundles `.next` (`BUILD_ARTIFACTS`)
Inspeção redigida de contexto confirmou zero segredos reais e zero credenciais admin nos bundles JS compilados de `apps/player/.next` e `apps/backoffice/.next`. Todos os 11 hits JS referem-se à propriedade visual `animationKey`/`animation_key` (`target_duration_ms: 1400`), e os demais 16 são chaves de preview/server-actions efêmeras geradas pelo Next.js (`preview-props.json`, `prerender-manifest.json`, `server-reference-manifest.json`, `.rscinfo`).
