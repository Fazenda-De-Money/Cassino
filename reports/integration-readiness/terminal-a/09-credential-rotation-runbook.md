# 09 — Runbook Operacional de Rotação e Credenciais Residuais

**Regra:** nenhum segredo real é registrado neste documento; `git filter-repo` e alterações na instância compartilhada `:5438` **não** devem ser executados sem autorização formal coordenada.

## 1. Chaves Privadas Históricas (`AUDIT-A-CRIT-004 = CONTAINED`)

- **Material afetado:** `services/pgsoft-h5/server.key` e `services/pgsoft-h5/src/server.key` presentes exclusivamente nos commits históricos `48ba2a763072` e `2aeca27f329a` (removidos do working tree em `cd391db6`). Certificado associado `O=HERCULES API` expirou em `2025-02-13` (`0` consumidores locais).
- **Ordem / Revogação:**
  1. Confirmar com responsável de infra externa que nenhum proxy/LB aceita o par `SHA-256 EF:16:E6:57:...:B9:75:4E`.
  2. Só reescrever histórico Git via `git filter-repo` após merge das branches ativas e coordenação de re-clone com toda a equipe.
  3. **Classificação mantida até conclusão:** `CONTAINED`.

## 2. Roles PostgreSQL `cz_fc_*` na Instância Compartilhada `:5438` (`AUDIT-A-HIGH-004`)

- **Consumidores:** Financial Core (`cz_fc_runtime`), migrador (`cz_fc_migrator`), backup (`cz_fc_backup`), leitura (`cz_fc_readonly`), auditor (`cz_fc_auditor`), reconciliador (`cz_fc_reconciler`).
- **Ordem de rotação segura:**
  1. Provisionar 6 senhas aleatórias >= 24 caracteres em cofre (`kh`), sem sufixo `-local-scram`.
  2. Executar `go run ./cmd/migrate -action=rotate-passwords` com `MIGRATE_DATABASE_URL` apontando para migrador autorizado e env vars `CZ_FC_{RUNTIME,MIGRATOR,BACKUP,READONLY,AUDITOR,RECONCILER}_PASSWORD`.
  3. Atualizar DSNs nos consumidores e habilitar `CORE_ZERO_FORBID_POSTGRES_ROLE=true` e `CORE_ZERO_REQUIRE_TLS=true` (em ambientes com TLS).
  4. **Validação:** conectar via `psql`/Financial Core `readyz` e confirmar falha de autenticação (`SCRAM`) para as strings antigas.
  5. **Rollback controlado:** reaplicar `ALTER ROLE cz_fc_* WITH PASSWORD ...` apenas com credencial temporária rotacionada (nunca voltar para `-local-scram`).

## 3. Segredos de Aplicação (`PAM`, `JWT`, `Redis`, `TOTP`)

| Variável | Consumidores | Ordem de Rotação | Impacto / Rollback | Responsável |
| --- | --- | --- | --- | --- |
| `PAM_INTERNAL_BFF_SECRET` | Player BFF -> Backoffice PAM (`config.ts`, `csrf.ts`) | Gerar >=32 bytes aleatórios -> atualizar Player + PAM juntos -> reiniciar | 401/403 BFF até sincronizar os 2 apps; rollback restaurando valor anterior no cofre | Ops / Terminal A+B |
| `IGC_JWT_SECRET`, `IGC_ADMIN_JWT_SECRET`, `IGC_PLAYER_JWT_SECRET` | Backoffice PAM (`jwt.ts`) | Rotacionar por contexto -> invalida sessões ativas (logout forçado) | Usuários reautenticam e emitem novos cookies/CSRF | Ops / PAM |
| `CORE_ZERO_TOKEN_SECRET`, `CORE_ZERO_{ADMIN,CLIENT,PAYOUT}_API_KEY` | PAM -> Financial Core -> Game Engine | Rotacionar chaves FC/PAM juntos -> reiniciar serviços | `401 unauthorized` em mismatch até reinício sincronizado | Ops / Financial Core |
| `IGC_LAB_TOTP_SEED` | Backoffice MFA (`lab-totp-seed.ts`) | Substituir apenas com re-enrollment MFA dos operadores | Requer novo QR/enrollment de TOTP | Admin Segurança |
| `REDIS_PASSWORD` | Redis + Financial Core (`pool`/cache) | Atualizar Redis `requirepass` + DSN consumers | Indisponibilidade momentânea até restart | Infra / CAIS |
