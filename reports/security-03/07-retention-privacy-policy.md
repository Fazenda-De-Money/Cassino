# Política Proposta de Privacidade, Exportação e Retenção (LGPD) — RR-07

> **Escopo:** Implementação sintética e proposta arquitetural para revisão jurídica/compliance. Não declara conformidade integral automática e **não** habilita exclusão automática sem política validada.

## 1. Endpoints e Garantias Implementadas
- **Exportação do titular (`GET /api/v1/pam/privacy/export`):**
  - Exige `pam:self:read` + `resourceOwnerId` anti-BOLA e `Cache-Control: no-store`.
  - Retorna perfil, preferências, limites, verificações simuladas, sessões sanitizadas, carteira virtual, ledger, rodadas e eventos auditáveis próprios.
  - **Redação garantida:** `password_hash`, `mfa_secret_enc`, `mfa_last_step`, `csrf_token` e `refresh_token_hash` nunca são retornados. Registra `PAM_DATA_EXPORTED` em `audit_logs`.
- **Anonimização controlada pós-encerramento (`POST /api/v1/admin/privacy/anonymize`):**
  - Restrita a `requireAdmin: true`, `allowRoles: ["COMPLIANCE", "SUPER_ADMIN"]`, `permission: "admin:users:write"`, justificativa `>= 10` chars e proibição de auto-anonimização.
  - Falha com `409 ACCOUNT_NOT_CLOSED` para qualquer conta que não esteja em `status === 'CLOSED'`.
  - Sobrescreve PII direto (`email`, `synthetic_handle`, `display_name`, `declared_birth_year`, zera MFA), remove artefatos operacionais transitórios (`simulated_email_outbox`, `password_reset_tokens`, `webauthn_challenges`), revoga passkeys/sessões e **preserva integralmente** registros contábeis/auditáveis sem quebrar `verifyAuditChain(db)`.
- **Prévia de retenção (`GET /api/v1/admin/privacy/retention-preview`):** modo exclusivamente **dry-run** (`automaticDeletionEnabled: false`), restrito a `COMPLIANCE`/`SUPER_ADMIN` (`admin:users:read_pii`).

## 2. Classificação Proposta: Dados Operacionais vs Retenção Obrigatória
| Classe | Tabelas | Regra Proposta | Ação |
| --- | --- | --- | --- |
| **Operacional transitório** | `sessions` (90d), `password_reset_tokens` (7d), `simulated_email_outbox` (30d), `webauthn_challenges` (1d), `rate_limit_buckets` (7d) | Expurgo após janela pós-expiração/revogação | Dry-run hoje; cron pós-aprovação |
| **Identidade pós-`CLOSED`** | `users` (campos PII direto) | Anonimização irreversível mediante solicitação | Executável por `COMPLIANCE`/`SUPER_ADMIN` |
| **Retenção obrigatória (protegido)** | `audit_logs`, `ledger_entries`, `game_rounds`, `reconciliation_reports`, `approval_requests` | Preservação contábil, prevenção à fraude e trilha regulatória | **Nunca** excluir automaticamente |
| **Backups** | Dumps SQL / SQLCipher / PG | `umask 077` (`0600`), rotação de chaves e janela de expiração definida em política aprovada | Não restaurar PII anonimizado sem re-aplicar registro de supressão |
