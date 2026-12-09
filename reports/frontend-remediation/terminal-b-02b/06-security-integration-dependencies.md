# 06 — Dependências de Segurança & Patches Obrigatórios (`SECURITY-RC-01`)

## 1. Verificação Empírica de Isolamento Administrativo na Branch B (§14)

Probes reais executados sobre `http://127.0.0.1:3522` (`Cassino-frontend-02 @ c7be81c6`) e inspeção do build compilado:
- **GET `/api/admin/risk` (anônimo):** HTTP **`200 OK`**, retorna JSON completo com limites e `"defaultLocalPinHint": "COREZERO-ADMIN"`.
- **GET `/api/admin/risk` (autenticado como `PLAYER`):** HTTP **`200 OK`**.
- **GET `/admin` (anônimo e `PLAYER`):** HTTP **`200 OK`**.
- **`apps/player/.next/server/app-paths-manifest.json`:** ainda contém `/admin/page`, `/api/admin/risk/route`, `/api/pg/launch/route`, `/jogos/pg/page` e `/jogos/pg/[id]/page` porque são **arquivos exclusivos do Terminal A**, propositalmente não modificados pelo Terminal B.
- **Status oficial na branch B isolada:** **`SECURITY_INTEGRATION_STATUS = PENDING_SECURITY_INTEGRATION`**. O Player **não** pode ser considerado isolado/seguro até integrar `SECURITY-RC-01`.

## 2. Análise dos Quatro Grupos de Patches Exigidos para `INTEGRATION-01`

Confirmada no código-fonte de `Cassino-frontend-02` a incompatibilidade exata documentada em `SECURITY-RC-01/02-required-frontend-patches.md`:

### Grupo 01 — `ImperialTigerOfficialGame.tsx` (`apps/player/src/components/fortune-tiger/ImperialTigerOfficialGame.tsx:191-195`)
- **Situação atual:** `handleSpin` faz `fetch("/api/play/arcade", { method: "POST", headers: { "Content-Type": "application/json" } ... })` sem `x-csrf-token`.
- **Impacto pós-merge:** retornará `403 CSRF_TOKEN_INVALIDO` sob `requirePlayerGameAccess(..., { mutating: true })`.
- **Patch obrigatório (Terminal C):** importar `readCsrfToken` de `@/lib/client/api`, enviar `"x-csrf-token": readCsrfToken()`, tratar `401`/`403` com estorno otimista (`bankroll.credit(currentStake)`) e orientação de sessão.

### Grupo 02 — `ObsidianBullOfficialGame.tsx` (`apps/player/src/components/obsidian-bull/ObsidianBullOfficialGame.tsx:169-173`)
- **Situação atual:** `handleSpin` (`obsidian_bull_spin` / `lunar_rabbit_spin`) faz `POST /api/play/arcade` apenas com `Content-Type: application/json`.
- **Patch obrigatório (Terminal C):** importar `readCsrfToken()`, enviar `"x-csrf-token": readCsrfToken()` e tratar `401`/`403` mantendo `bankroll.credit(currentStake)`.

### Grupo 03 — `EmeraldStageWorkspace.tsx` (`apps/player/src/components/presentation-05d/EmeraldStageWorkspace.tsx:368-378`)
- **Situação atual:** `handleRequestRound` chama `fetch("/api/play/round", { method: "POST", headers: { "Content-Type": "application/json" } ... })` sem `x-csrf-token`.
- **Patch obrigatório (Terminal C):** incluir `"x-csrf-token": readCsrfToken()` mantendo estorno `updateBalance((prev) => prev + debitMinor)` e mensagem amigável em `401`/`403`.

### Grupo 04 — `PlayerRegisterForm.tsx` + `register-validation.ts` (+ reflexo em `SecuritySection.tsx` & `PlayerAuthEngine.tsx`)
- **Situação atual verificada (`register-validation.ts:46-50,86-102` e `PlayerRegisterForm.tsx:27-31`):** exige `6..128` chars + `1 maiúscula` + `1 minúscula`, blocklist de 7 palavras, e mostra chips `"6+ caracteres"`, `"1 maiúscula"`, `"1 minúscula"`.
- **Contrato imutável do PAM (`argon2.ts` do Terminal A):** exige **`12..128` caracteres**, `>= 4` chars distintos, blocklist expandida (21 termos) + `TRIVIAL_SEQUENCES`, **sem** obrigar maiúscula/minúscula/dígito/símbolo (passphrases com espaços/Unicode aceitas conforme NIST SP 800-63B).
- **Reflexo obrigatório:** `SecuritySection.tsx:79` (alteração de senha no `/account/security`) e `PlayerAuthEngine.tsx:160` (redefinição em `/recover`) também chamam `validatePassword` de `register-validation.ts`. Atualizar `register-validation.ts` + chips em `PlayerRegisterForm.tsx` + mensagens auxiliares em `SecuritySection`/`PlayerAuthEngine` corrige todos os fluxos sem enfraquecer `argon2.ts`.
