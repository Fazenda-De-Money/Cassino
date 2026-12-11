# 13 — Testes de Regressão e Segurança

- **Typecheck & Lint:** Player `tsc --noEmit` + `eslint` (`0` erros); Backoffice `pnpm typecheck` + `pnpm lint` (`0` erros).
- **Build de produção:** Player e Backoffice compilados sequencialmente (`NODE_OPTIONS="--max-old-space-size=1024"`).
- **Vitest:**
  - Player: `64/64` arquivos, `237/237` testes aprovados.
  - Backoffice: `30/30` arquivos, `107/107` testes aprovados (+ `3/3` Live FC = `110/110` sem falhas).
  - Live FC (`http://127.0.0.1:18990`): `3/3` aprovados, `0` ignorados.
- **Segurança Live (`:4622` / `:4623` / `:14623`):**
  - Backoffice mTLS válido: HTTP `200` · Sem cert: rejeitado (`ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED`) · Rogue cert: rejeitado (`ECONNRESET`) · Revogado: HTTP `403` · Direto `:14623`: HTTP `403`.
  - Quarentena de anexo suporte: HTTP `423` (fail-closed).
  - PGSoft bloqueado: HTTP `410` · Arcade bloqueado: HTTP `403`.
  - Mailpit local SMTP: HTTP `200`, `From: NobreBet Local <no-reply@nobrebet.local>`, assunto NobreBet confirmado.
  - Gitleaks delta (`d65ece18..HEAD`): `0` vazamentos.
