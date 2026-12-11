# 14 — Privacidade e Retenção (`LGPD Cross-Module`)

Validado ao vivo via `verify-ops-matrix.mjs` (`evidence/privacy-csp-perf.json`) utilizando apenas identidades e dados sintéticos:

- **Exportação Cross-Module (`GET /api/v1/pam/privacy/export`):** retorna pacote consolidado (`subject`, `sessions`, `auditEvents`, preferências/chamados/notificações); verificado zero presença de dados de `player.beta` no pacote de `player.alpha`.
- **Consentimento Padrão & Revogação:** contas recém-registradas iniciam com `analytics_opt_in = 0` (`false`); alternância `true -> false` persiste em `user_privacy_settings` e invalida coleta em `/api/telemetry`.
- **GPC & DNT:** requisições a `GET/POST /api/telemetry` com `Sec-GPC: 1` ou `DNT: 1` retornam `enabled: false` e descartam lote com `HTTP 204` (`x-telemetry-dropped`).
- **k-Anonymity (`k = 5`):** `/api/v1/admin/analytics/summary` reportou `meta.kAnonymity = 5`, suprimindo buckets abaixo do limiar.
- **Encerramento & Anonimização:** conta sintética fresca encerrada via `POST /api/pam/close-account` e anonimizada com sucesso por `compliance@lab.igaming.test` (`POST /api/v1/admin/privacy/anonymize`).
- **Retenção (Dry-Run):** `GET /api/v1/admin/privacy/retention-preview` retornou `HTTP 200` com classificação entre tabelas elegíveis (`sessions`, `password_reset_tokens`, `simulated_email_outbox`, `webauthn_challenges`, `rate_limit_buckets`) e protegidas (`audit_logs`, `ledger_entries`, `game_rounds`, `reconciliation_reports`, `approval_requests`). **Nenhum expurgo irreversível foi aplicado sem aprovação jurídica.**
