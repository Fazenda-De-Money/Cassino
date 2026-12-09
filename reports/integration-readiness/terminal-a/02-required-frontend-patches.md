# 02 — Quatro Patches Obrigatórios no Frontend (`Cassino-frontend-02 @ f138538f`)

Os arquivos abaixo foram modificados pelo Terminal B e **não foram editados pelo Terminal A** por regra de isolamento. Sem estes patches no merge `INTEGRATION-01`, as ações de jogo retornam `403 CSRF_TOKEN_INVALIDO` e senhas válidas no client de 6–11 caracteres falham no PAM com `400 WEAK_PASSWORD`.

## Patch 1 — `ImperialTigerOfficialGame.tsx`

- **Caminho:** `apps/player/src/components/fortune-tiger/ImperialTigerOfficialGame.tsx:191-195`
- **Componente / Função:** `ImperialTigerOfficialGame` -> `handleSpin` (`fetch("/api/play/arcade", { method: "POST" })`)
- **Contrato anterior:** enviava apenas `Content-Type: application/json` (validava somente `Origin` pré-`c7207430`).
- **Contrato atualizado:** exige sessão autenticada, `Origin`/`Sec-Fetch-Site` e header `x-csrf-token` === cookie `cz_player_csrf` (`401`/`403`).
- **Alteração mínima:** importar `readCsrfToken` de `@/lib/client/api`, incluir `"x-csrf-token": readCsrfToken()` nos headers e tratar explicitamente `res.status === 401 || res.status === 403` exibindo orientação de login/atualização de sessão sem perder estorno otimista (`bankroll.credit(currentStake)`).
```diff
+import { readCsrfToken } from "@/lib/client/api";
 ...
-      const res = await fetch("/api/play/arcade", {
-        method: "POST",
-        headers: { "Content-Type": "application/json" },
-        body: JSON.stringify({ action: "imperial_tiger_spin", stakeMinor: currentStake }),
-      });
+      const res = await fetch("/api/play/arcade", {
+        method: "POST",
+        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
+        body: JSON.stringify({ action: "imperial_tiger_spin", stakeMinor: currentStake }),
+      });
```
- **Regressão:** sessão + `x-csrf-token` -> `200`; sem `x-csrf-token` -> `403` com estorno local de `currentStake`; sem sessão -> `401`.

## Patch 2 — `ObsidianBullOfficialGame.tsx`

- **Caminho:** `apps/player/src/components/obsidian-bull/ObsidianBullOfficialGame.tsx:169-173`
- **Componente / Função:** `ObsidianBullOfficialGame` -> `handleSpin` (`fetch("/api/play/arcade", { method: "POST" })`)
- **Incompatibilidade:** mesmo motivo do Patch 1 (`requirePlayerGameAccess(..., { mutating: true })`).
```diff
+import { readCsrfToken } from "@/lib/client/api";
 ...
-      const res = await fetch("/api/play/arcade", {
-        method: "POST",
-        headers: { "Content-Type": "application/json" },
-        body: JSON.stringify({ action: theme.apiAction, stakeMinor: currentStake }),
-      });
+      const res = await fetch("/api/play/arcade", {
+        method: "POST",
+        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
+        body: JSON.stringify({ action: theme.apiAction, stakeMinor: currentStake }),
+      });
```
- **Regressão:** testar `obsidian_bull_spin` e `lunar_rabbit_spin` com e sem `x-csrf-token` (`200` vs `403`) e sem sessão (`401`).

## Patch 3 — `EmeraldStageWorkspace.tsx`

- **Caminho:** `apps/player/src/components/presentation-05d/EmeraldStageWorkspace.tsx:368-378`
- **Componente / Função:** `EmeraldStageWorkspace` -> `handleRequestRound` (`fetch("/api/play/round", { method: "POST" })`)
- **Contrato atualizado:** `/api/play/round` agora exige double-submit CSRF além de sessão e `Origin`.
```diff
+import { readCsrfToken } from "@/lib/client/api";
 ...
-      const response = await fetch("/api/play/round", {
-        method: "POST",
-        headers: { "Content-Type": "application/json" },
+      const response = await fetch("/api/play/round", {
+        method: "POST",
+        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
```
- **Regressão:** rodada ao vivo autenticada -> `200`; token CSRF ausente -> `403 CSRF_TOKEN_INVALIDO`; `401` exibe erro e restaura `updateBalance`.

## Patch 4 — `PlayerRegisterForm.tsx` (+ módulo compartilhado `register-validation.ts`)

- **Caminhos:** `apps/player/src/components/auth-18c/PlayerRegisterForm.tsx:27-31,118` e `apps/player/src/lib/validation/register-validation.ts:41-53,86-102` (também consumido por `SecuritySection.tsx:79` e `PlayerAuthEngine.tsx:160`).
- **Incompatibilidade:** frontend exibe chip `"6+ caracteres"` e valida `< 6` + exige maiúscula/minúscula, enquanto `apps/backoffice/src/lib/security/argon2.ts:45-63` exige `12..128` chars (NIST SP 800-63B, suporta passphrases sem exigir maiúscula/dígito/símbolo), `>= 4` chars distintos e blocklist/anti-sequência.
- **Alteração mínima:** atualizar `evaluatePasswordRules` e `validatePassword` em `register-validation.ts` para espelhar `12..128` chars + diversidade `>= 4` + sem sequência trivial + blocklist ampliada, e ajustar `RULE_CHIP_LABELS` em `PlayerRegisterForm.tsx:27-31` para `"12+ caracteres"`, `"4+ distintos"` e `"Sem sequência/comum"` (ver `04-registration-contract.md` e atualizar `register-validation.test.ts`).
- **Regressão:** senha de 11 chars bloqueada no formulário e retornando `400` no PAM; passphrase `"passaro azul pousou no telhado"` aceita (`201`) em UI + PAM.
