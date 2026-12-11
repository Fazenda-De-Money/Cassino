# 06 — Revisão de Recuperação de Senha (`PLAYER-SERVICES-01`)

> Escopo conforme diretriz §11: revisão diagnóstica e documental sem alterar a camada de autenticação do Terminal A.

## 1. Fluxo Auditado no Código Vivo
- **Frontend (`apps/player/src/components/auth-18c/PlayerAuthEngine.tsx`, linhas 165–223):**
  - Solicitação envia `POST /api/auth/password-reset/request` (`email`), mostrando o texto retornado ou fallback neutro anti-enumeração.
  - Confirmação envia `POST /api/auth/password-reset/confirm` (`token`, `newPassword`), tratando MFA se `mfaRequired` e exibindo erro explícito retornado pela API (`ApiClientError.message`) sem falsos positivos.
- **BFF (`apps/player/src/app/api/auth/password-reset/{request,confirm}/route.ts`):** encaminha ao PAM com `forwardToPam(..., { method: "POST" })` validando SameOrigin.
- **Backend PAM (`apps/backoffice/src/lib/services/auth/password-reset-service.ts`):**
  - Rate limit por IP hash (`pwreset:${ipHash}`).
  - Valida contexto (`PLAYER` vs `ADMIN`), impedindo recuperação cruzada (`PASSWORD_RESET_CONTEXT_MISMATCH`).
  - Gera token aleatório de 32 bytes, persiste apenas `sha256Hex(rawToken)` em `password_reset_tokens` (validade 15 minutos, uso único atômico `AND used_at IS NULL`), registra evento em `simulated_email_outbox` com `token_preview_ref = 'redacted:<prefix>'` e revoga todas as sessões e refresh tokens após a redefinição.

## 2. Achados e Dependências Operacionais
1. **Caixa de e-mail exclusivamente simulada:** em ambiente local/homologação não há provedor SMTP real conectado. `simulated_email_outbox` armazena apenas `redacted:<hash12>`, portanto operadores/usuários finais em ambiente sem SMTP externo não recebem o token em claro fora de `NODE_ENV=test` (`consumeLastResetTokenForTest`).
2. **UX em falhas de backend:** verificado em teste real no Playwright (`/recover`) que falhas HTTP do PAM/BFF não exibem confirmação enganosa; `bannerError` captura `ApiClientError.message`.
3. **Recomendação para produção (pós-homologação):** integrar adapter SMTP/transacional fora do banco (ex.: fila dedicada com template sem vazar PII em logs) antes de expor `/recover` a usuários externos.
