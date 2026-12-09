# 17 — Manifesto de Integração Controlada com Terminal B (`FRONTEND-02`)

- **Branch Terminal A:** `security/mission-01-critical-remediation` (`HEAD 00865dcc`)
- **Branch Terminal B:** `fix/mission-01` -> `fix/mission-frontend-02-consolidation` (`HEAD f138538f` em `/home/curto-circuito/Documentos/DEV/Cassino-frontend-02`)
- **Worktree do Terminal B foi modificada?** **Não.** Integração automatizada desativada por governança.

## 1. Mapa de Sobreposição Real de Arquivos (`git diff --name-only origin/main...HEAD`)

- Único arquivo modificado simultaneamente pelas duas branches: **`apps/player/next.config.ts`** (preservar `frame-src 'self'`, remoção de `http://localhost` e header `Strict-Transport-Security` definidos pelo Terminal A; mesclar apenas flags visuais `DESIGN_LAB` se aplicáveis e não em produção).

## 2. Patches Obrigatórios ao Integrar Terminal B

| Arquivo (`Cassino-frontend-02`) | Alteração Necessária no Merge | Severidade se Omitido |
| --- | --- | --- |
| `apps/player/src/components/fortune-tiger/ImperialTigerOfficialGame.tsx:189-193` | Importar `readCsrfToken` de `@/lib/client/api` e incluir `"x-csrf-token": readCsrfToken()` no `fetch("/api/play/arcade", ...)` | **Quebra HTTP 403 (`CSRF_TOKEN_INVALIDO`)** |
| `apps/player/src/components/obsidian-bull/ObsidianBullOfficialGame.tsx:167-171` | Idem para `fetch("/api/play/arcade", ...)` | **Quebra HTTP 403** |
| `apps/player/src/components/presentation-05d/EmeraldStageWorkspace.tsx:366-376` | Idem para `fetch("/api/play/round", ...)` | **Quebra HTTP 403** |
| `apps/player/src/components/auth-18c/PlayerRegisterForm.tsx:27` + `apps/player/src/lib/validation/register-validation.ts:47,91` | Alinhar UI/regra client para **12+ caracteres** (NIST SP 800-63B, compatível com PAM `argon2.ts`) | Erro `400 WEAK_PASSWORD` em senhas 6–11 chars |

## 3. Contratos e Endpoints Que Não Podem Regredir no Merge

1. `services/pgsoft-h5`: **permanecer 100% ausente**; `GET/POST /api/pg/launch` retorna `410`.
2. `POST /api/play/arcade` (`crash_start` / `crash_settle`): retorna `410 ARCADE_CRASH_ISOLATED`.
3. `GET /admin` e `GET /api/admin/risk` no Player: retornam `404`.
4. `GET /api/catalog/integrity`: autenticado, retorna manifesto SHA-256 imutável dos 6 jogos.
5. `CanonicalBalanceReadSchema` (`apps/player/src/lib/contracts/balance-read-contract.ts`): obrigatório para renderização de saldo com estados `OK | LOADING | UNAVAILABLE | ERROR` e bloqueio de `DEMO_CLIENT_UNTRUSTED`.
