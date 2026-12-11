# 02 — Recuperação de Senha Operacional Local (SMTP)

- **Commits:** `beed079b` (transporte SMTP loopback + revogação prévia) e `ca23a9c7` (emulador Mailpit + testes).
- **Implementação:**
  - `apps/backoffice/src/lib/services/auth/smtp-client.ts`: cliente RFC 5321 em `node:net`, restrito estritamente a `127.0.0.1`/`::1`/`localhost` (`SMTP_NON_LOOPBACK_FORBIDDEN`), sanitização contra CRLF injection, dot-stuffing e timeout de `3 s`.
  - `apps/backoffice/src/lib/services/auth/password-reset-service.ts`: `requestPasswordResetWithSmtp` envia URL `/recover?token=...` via SMTP quando `IGC_SMTP_HOST`/`IGC_SMTP_PORT` estão configurados; revoga tokens não utilizados anteriores do usuário; nunca registra token completo em `simulated_email_outbox` (`redacted:<hash12>`) nem em logs; registra `PASSWORD_RESET_DELIVERY_FAILED` (`outcome: "ERROR"`) caso o transporte falhe, preservando resposta genérica `200` anti-enumeração.
  - `scripts/ops/local-mailpit.mjs`: servidor local SMTP (`127.0.0.1:18685`) + API HTTP compatível com Mailpit (`127.0.0.1:18686`).

## Evidências

- **Unit/Integration (`password-recovery-smtp.test.ts`):** `3/3` testes aprovados (rejeição não-loopback, entrega SMTP com expiração/uso único/invalidação de sessão/auditoria, revogação de token anterior).
- **E2E Ao Vivo (`:4222/:4223` + `:18686`):** solicitação via `/api/auth/password-reset/request` -> captura no Mailpit local -> confirmação via `/api/auth/password-reset/confirm` -> reuso rejeitado (`400`) -> sessão anterior invalidada (`401`) -> login novo (`200`).
- **Dependência externa:** binário oficial `mailpit` ausente no host; utilizado emulador `local-mailpit.mjs` compatível com o contrato HTTP/SMTP exclusivamente em loopback.
