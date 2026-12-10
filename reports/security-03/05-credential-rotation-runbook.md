# Runbook de Credenciais e Rotação Coordenada — RR-01, RR-02 e RR-15

## 1. Reclassificação Definitiva de Segredos (Zero Impressão de Valores)
- **Branch diff (`9c7342fd..HEAD`):** `0` achados no `gitleaks 8.30.1`.
- **Working tree (`gitleaks dir`):** `42` ocorrências em artefatos compilados locais (`.next/`) e `isolation-06c.test.ts:220` -> classificadas como `SYNTHETIC_TEST_ONLY` / `BUILD_ARTIFACTS`.
- **Histórico Git local (`gitleaks git`):** `125` ocorrências históricas -> classificadas como `HISTORICAL_SECRET` / `CONTAINED` / `ROTATION_REQUIRED` (sem `git filter-repo` nem `force-push`, preservando integridade histórica).
  - **Chaves TLS históricas (`server.key` / `server.crt`):** `HISTORICAL_SECRET` + `CONTAINED` (fora do runtime/working tree; manter não aceita em qualquer ambiente local/CAIS).
  - **Senhas de migrations (`000004`/`000008`/`000010`):** 7 roles `LOGIN` (`cz_fc_runtime`, `cz_fc_migrator`, `cz_fc_backup`, `cz_fc_readonly`, `cz_fc_auditor`, `cz_fc_reconciler`, `cz_fc_monitor`) -> `LOCAL_DEVELOPMENT` / `ROTATION_REQUIRED` em instância compartilhada `:5438`.
  - **Credenciais externas (tokens CAIS/GitHub/Cloudflare/IA):** `EXTERNAL_MANAGED` — rotação sob responsabilidade exclusiva do proprietário nos provedores; não testadas contra serviços externos.

## 2. Procedimento Operacional de Rotação PG `:5438` (Janela Autorizada)
1. **Pré-condições:** confirmar aprovação da janela pelo proprietário; usar umask restritivo (`umask 077`, garante arquivo `0600` desde a criação — corrige `RR-15`).
2. **Backup pré-rotação (role `cz_fc_backup`, sem `SUPERUSER`/`BYPASSRLS`):**
   `(umask 077 && PGPASSWORD="$CZ_FC_BACKUP_PASSWORD" pg_dump -h 127.0.0.1 -p 5438 -U cz_fc_backup --enable-row-security --no-owner --no-acl corezero > "/caminho/seguro/backup_$(date -u +%Y%m%dT%H%M%SZ).sql")`
   Confirmar `stat -c %a` igual a `600`.
3. **Gerar novas senhas CSPRNG (sem gravar em Git):** exportar `CZ_FC_RUNTIME_PASSWORD`, `CZ_FC_MIGRATOR_PASSWORD`, `CZ_FC_BACKUP_PASSWORD`, `CZ_FC_READONLY_PASSWORD`, `CZ_FC_AUDITOR_PASSWORD`, `CZ_FC_RECONCILER_PASSWORD`, `CZ_FC_MONITOR_PASSWORD`.
4. **Executar rotação:** `MIGRATION_DATABASE_URL=... go run ./cmd/migrate -action rotate-passwords -allow-admin-role`.
5. **Reinjetar runtime:** atualizar cofre/env dos serviços (`Financial Core`, monitores) e reiniciar processos sem `CORE_ZERO_ALLOW_INSECURE_DEV`.
6. **Validação e rollback:** testar conexão das 7 roles novas e confirmar rejeição das anteriores (`SCRAM-SHA-256`). Em falha, restaurar snapshot de credencial anterior via acesso admin coordenado ou restaurar dump `0600` em instância limpa.

## 3. Evidência Executada em PG 17.12 Descartável (`:19438`)
- `rotate-passwords`: todas as **7 roles LOGIN** (incluindo `cz_fc_monitor`) rotacionadas e validadas; senha legada de `cz_fc_monitor` rejeitada.
- `umask 077` `pg_dump` + restore em `corezero_restore`: arquivo `mode=600`, contagem de `wallets` preservada (`5 = 5`).
- Nota: instância compartilhada `:5438` **não** foi alterada nesta missão conforme governança.
