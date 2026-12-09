# 14 — Relatório da Reauditoria Independente (`independent-security-reviewer`)

- **Agente revisor separado:** `independent-security-reviewer` (`conversationId: 5415037b-c661-4d85-b790-d81005c26743`, somente leitura).
- **Submissão em duas rodadas reais:**
  1. Rodada 1 sobre `HEAD 24133605` (23 commits): revisão completa dos diffs, código vivo e scanners.
  2. Rodada 2 após correções em `HEAD 00865dcc` (commits `89bc5f94` e `00865dcc`).
- **Status:** `INDEPENDENT_REAUDIT_STATUS = EXECUTED_VERIFIED`.

## 1. Principais Achados da Rodada 1 (sobre `24133605`)

1. **HIGH — Topologia `compose.staging.yml` quebrada pelo anti-SSRF:** `apps/backoffice/src/lib/financial-core/config.ts` bloqueava `http://financial-core:8080`, `game-engine`, `payments-sim` e `player`, e `compose.staging.yml` omitia `PLAYER_ALLOWED_INTERNAL_HOSTS`.
2. **HIGH (regressão CSRF) — 5 arquivos do Player sem `x-csrf-token`:** `EmeraldSlotsPocWorkspace.tsx`, `runtime-controllers.ts` e os 3 componentes modificados pelo Terminal B (`ImperialTigerOfficialGame.tsx`, `ObsidianBullOfficialGame.tsx`, `EmeraldStageWorkspace.tsx`).
3. **MEDIUM — IDOR de sessão Mines (`arcade-round-engine.ts`):** `gameId` de Mines não possuía `ownerId` ligado a `access.actor.id`.
4. **MEDIUM — `cashedOutAtX100` residual em Semgrep (`arcade/route.ts:38`, `arcade-round-engine.ts:261`)** e **headers HTTP duplicados** no `authenticateRequest` do Financial Core (`r.Header.Get`).
5. **Rebaixamento obrigatório de status inflados em `findings-remediation.json`:** `HIGH-001`, `HIGH-006`, `HIGH-007` e `NT-006` não podiam permanecer como `FIXED_VERIFIED` / "0 achados".

## 2. Verificação Adversarial da Rodada 2 (sobre `00865dcc`)

- **`89bc5f94`:** fechou o bloqueio Docker sem abrir SSRF externo (`PAM_ALLOWED_INTERNAL_HOSTS` opt-in com regex estrito `^[a-z0-9][a-z0-9-]{0,62}$`; bypass por `Host` evitado porque `isVerifiedInternalPlayerBff` roda antes da checagem de `Host`).
- **`00865dcc`:** fechou o IDOR de Mines (`ownerId` `401`/`403`), adicionou `x-csrf-token` em `EmeraldSlotsPocWorkspace.tsx` e `runtime-controllers.ts`, zerou `core-zero-forbid-crash-point-leak` no Semgrep (`9` achados totais no repo) e rejeitou headers duplicados `Authorization` / `X-API-Key` no Financial Core (`401`).
- **Ressalvas honestas preservadas no relatório final:**
  - Os 3 componentes do Terminal B e `PlayerRegisterForm.tsx` / `register-validation.ts` permanecem pendentes de integração no Terminal B (`HIGH-001` e `HIGH-006 = PARTIALLY_FIXED`).
  - `/api/services/health` e `/api/verify` permanecem sem auth de sessão (`HIGH-001`).
  - `pool.go` mantém `ForbidPostgresRole`/`RequireTLS` `false` por default sem env; `:5438` vivo e Dockerfiles sem digest/@sha256 seguem como `PARTIALLY_FIXED`.
