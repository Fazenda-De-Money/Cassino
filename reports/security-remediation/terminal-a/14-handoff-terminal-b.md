# Handoff Terminal A -> Terminal B (Atualizado SECURITY-01B)

- **Branch Segurança (Terminal A):** `security/mission-01-critical-remediation` (`HEAD 00865dcc`, base `origin/main @ c6b7db0b`)
- **Branch Frontend (Terminal B verificada em leitura):** `fix/mission-frontend-02-consolidation` (`HEAD f138538f` em `/home/curto-circuito/Documentos/DEV/Cassino-frontend-02`)
- **Worktree Terminal B tocada:** **NÃO** (apenas leitura/diff)

## 1. Resumo dos Bloqueios e Mudanças de Segurança

1. **`services/pgsoft-h5` removido (`320b5df4`, `043c5376`, `b031728b`):** 2.276 arquivos removidos do working tree. `/api/pg/launch` retorna HTTP `410 PGSOFT_SERVICE_QUARANTINED`. Não reintroduzir assets, rotas ou dependências PGSoft H5 durante o merge.
2. **Crash em `/api/play/arcade` (`d2fcfa37`, `00865dcc`):** `crash_start` e `crash_settle` retornam HTTP `410 ARCADE_CRASH_ISOLATED`. Campo `cashedOutAtX100` removido do contrato/assinatura (Semgrep `core-zero-forbid-crash-point-leak = 0`). Não reativar Crash demo no frontend.
3. **Rotas `/admin` removidas do Player (`a9fe6581`, `daedc088`):** `GET /admin` = `404`, `GET /api/admin/risk` = `404`. Backoffice permanece isolado na porta `3000`.
4. **CSRF double-submit + `Sec-Fetch-Site` (`c7207430`, `00865dcc`):** todas as rotas mutáveis (`/api/play/arcade`, `/api/play/round`, `/api/poc-13d1/demo-round`, `/api/game-lab-13d2/demo-round`, `/api/stake-rgs/...`) exigem sessão autenticada, `Origin` válido, `Sec-Fetch-Site` em `{same-origin, none}` e header `x-csrf-token` igual ao cookie `cz_player_csrf` (`403 CSRF_TOKEN_INVALIDO`).
5. **Isolamento de dono em Mines (`00865dcc`):** `arcade-round-engine.ts` vincula `gameId` de Mines a `access.actor.id` (`ownerId`); acesso cruzado retorna `403`.
6. **Política de senha PAM (`c7207430`):** PAM (`apps/backoffice/src/lib/security/argon2.ts`) exige `12..128` caracteres (NIST SP 800-63B, suportando passphrases sem exigir símbolo/maiúscula), blocklist ampliada e anti-sequência.
7. **Topologia Docker / Allowlist SSRF (`89bc5f94`):** `compose.staging.yml` agora define `PAM_ALLOWED_INTERNAL_HOSTS` e `PLAYER_ALLOWED_INTERNAL_HOSTS`.
8. **Contrato Canônico de Saldo e Catálogo (`24133605`):**
   - Leitura de saldo sintético deve obedecer `apps/player/src/lib/contracts/balance-read-contract.ts` (`CanonicalBalanceReadSchema`, `states: OK|LOADING|UNAVAILABLE|ERROR`, proibindo promover `DEMO_CLIENT_UNTRUSTED` a fonte autoritativa).
   - Catálogo imutável somente-leitura disponível em `GET /api/catalog/integrity` (autenticado, `200`, 6 modelos, `manifest_sha256`).

## 2. Ações Obrigatórias no Terminal B Antes do Merge

| Arquivo em `Cassino-frontend-02` | Motivo | Ação exigida |
| --- | --- | --- |
| `apps/player/next.config.ts` | Única sobreposição de arquivo em `git diff --name-only` | Preservar `frame-src 'self'`, remoção de `localhost` e header `Strict-Transport-Security` |
| `apps/player/src/components/fortune-tiger/ImperialTigerOfficialGame.tsx` (`:189-193`) | `fetch("/api/play/arcade", { method: "POST" })` sem header `x-csrf-token` -> `403` | Importar `readCsrfToken` de `@/lib/client/api` e enviar `"x-csrf-token": readCsrfToken()` |
| `apps/player/src/components/obsidian-bull/ObsidianBullOfficialGame.tsx` (`:167-171`) | `fetch("/api/play/arcade", { method: "POST" })` sem header `x-csrf-token` -> `403` | Enviar `"x-csrf-token": readCsrfToken()` |
| `apps/player/src/components/presentation-05d/EmeraldStageWorkspace.tsx` (`:366-376`) | `fetch("/api/play/round", { method: "POST" })` sem header `x-csrf-token` -> `403` | Enviar `"x-csrf-token": readCsrfToken()` |
| `apps/player/src/components/auth-18c/PlayerRegisterForm.tsx` (`:27`) + `register-validation.ts` (`:47,91`) | UI exibe `6+ caracteres` enquanto PAM rejeita `< 12` chars (`400 WEAK_PASSWORD`) | Atualizar validação/chips de UI para `12+ caracteres` (NIST SP 800-63B) |
