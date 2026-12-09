# 00 — Security Freeze (`SECURITY-RC-01`)

- **Identificador RC:** `SECURITY-RC-01`
- **Branch:** `security/mission-01-critical-remediation`
- **Baseline 01B HEAD:** `23cc72b9d6705c1c177a7a8ef228421124658601` (`28` commits acima de `origin/main @ c6b7db0b`)
- **Code HEAD:** `00865dcc` (último commit com alteração executável)
- **Worktree:** `/home/curto-circuito/Documentos/DEV/Cassino-security-01` (`git status --porcelain` limpo antes desta entrega)
- **Regra de Freeze:** `SECURITY_FREEZE = TRUE`, `NEW_FEATURES = FALSE`, `MAIN_MERGE = FALSE`, `GIT_PUSH = FALSE`.

## 1. Integridade da Entrega `SECURITY-01B` (`terminal-a-01b/`)

- `sha256sum -c checksums.sha256`: **22/22 `SUCESSO`**, `0` ausentes, `0` divergentes.
- `grep -c "checksums.sha256" checksums.sha256`: **`0`** (o manifesto exclui adequadamente a si próprio).
- `git diff --check origin/main...HEAD`: exit **`0`**.
- `git rev-list --count origin/main..HEAD` na âncora `23cc72b9`: **`28` commits** confirmados.

## 2. Equivalência de Código e Escopo Exato dos Testes (Seção 12)

- `git diff --name-only 00865dcc..23cc72b9 -- ':!reports/'` = **vazio** (nenhum código executável mudou nos 3 commits finais de documentação `6fd968f6`, `af1965b3`, `23cc72b9`).
- `gitleaks git --log-opts="origin/main..23cc72b9" --redact`: **`1` hit total** (`cd391db6f479` `apps/player/tests/unit/security-bff-secret.test.ts:26`, fixture unitária) — **0** achados novos em `6fd968f6..23cc72b9`.
- **Registros separados por commit (sem transporte automático entre HEADs):**
  - **Validado diretamente em `00865dcc` (equivalente em código a `23cc72b9`):** Go `-race` e `go vet` (Financial Core + Core-Zero raiz), `govulncheck` (`0`), `gosec` (`7`: 2 `G101` FP + 5 `G204` `testutil`), Backoffice `typecheck`/`lint`/`build`/`vitest` (`14/14`, `60 passed | 3 skipped`), Player `typecheck`/`lint`/`build`/`vitest` (`52/52`, `185 passed`), `pnpm audit`/`npm audit` (`0`), `trivy config` (`0` misconfigs), Semgrep offline (`9` achados, `0` `crash-point-leak`), reauditoria independente rodada 2 (`5415037b`).
  - **Validado anteriormente em `24133605` (2 commits de código antes de `00865dcc`, `diff = 11 arquivos, +175/-26`):** smoke full-stack loopback (`:15439/:16379/:18080/:18081/:13100/:13102`), Chrome Headless CSP (`0` violações), Gitleaks 5 escopos (`WORKING_TREE=42`, `TRACKED=24`, `BUILD_BO=8`, `BUILD_PL=19`, `ALL_REFS=125` com `4` `private-key` históricos). **Reexecução obrigatória em `INTEGRATION-01`.**

## 3. Separação Explícita dos Commits de Remoção de Legado

Os commits ordinários de código/docs da branch respeitam o teto de **`<= 359` linhas** alteradas (`d587064a`: `+356/-3`). Os **3 commits de remoção em massa de `services/pgsoft-h5`** são documentados em separado por terem excluído 2.276 arquivos legados de uma única vez:
1. `320b5df4`: `-20.421` linhas em `42` arquivos (runtime/SQL/lockfiles).
2. `043c5376`: `-74.395` linhas em `46` arquivos (`src/jsons/*`).
3. `b031728b`: `-5.270` linhas em `2.188` arquivos (`src/public/*`).
*(Também houve deleção isolada da UI administrativa legada em `daedc088`: `-504` linhas em `apps/player/src/app/admin/page.tsx`.)*
