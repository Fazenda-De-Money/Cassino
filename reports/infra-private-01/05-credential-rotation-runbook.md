# 05 — Plano Definitivo de Rotação de Credenciais (`:5438` e Histórico)

- **Classificação:** `OWNER_ACTION_REQUIRED` para execução na instância compartilhada PostgreSQL `:5438` (preservada intocada nesta missão) e eventuais contas externas.
- **Segredos impressos neste documento:** **zero** (regras de redação estritas mantidas).

## 1. Inventário de Achados Históricos (`125` no histórico Git)

- `125` achados mapeados em `2.470` commits originais (`83` fingerprints únicos, `42` duplicados em commits anteriores):
  - `72` em `services/pgsoft-h5/` (componente removido/bloqueado);
  - `49` em fixtures/testes/pesquisa (`*_test.go`, `catalog-fixtures/`);
  - `4` em labs locais removidos;
  - `0` credenciais externas confirmadas como válidas no momento.
- **Delta `feat/infra-private-01`:** O commit `a177dd6c` introduziu `1` constante hex sintética de 64 chars em `apps/backoffice/tests/integration/private-admin-perimeter.test.ts:16` (`generic-api-key`). Sem reescrever histórico (`HISTORY_REWRITE=FALSE`), o commit `944cf4ae` substituiu a constante literal por geração sintética em runtime (`crypto.randomBytes(32)`), levando `gitleaks dir` nos arquivos atuais alterados para **`0` achados**.

## 2. Runbook Operacional Definitivo — PostgreSQL Compartilhado `:5438`

### 2.1 Consumidores e Roles Alvo
Roles segregadas do Financial Core: `cz_fc_runtime`, `cz_fc_migrator`, `cz_fc_backup`, `cz_fc_readonly`, `cz_fc_auditor`, `cz_fc_reconciler`, `cz_fc_monitor`.

### 2.2 Ações Dependentes de Autorização do Proprietário
1. Aprovação formal da janela de manutenção e pausa coordenada dos consumidores legados conectados à `:5438`.
2. Injeção das novas senhas diretamente no cofre de segredos (`KeyHybrid` / gestor de segredos do host) sem gravação em Git.
3. Confirmação manual de encerramento de sessões antigas (`pg_terminate_backend`) se algum consumidor retiver conexão após restart.

### 2.3 Ordem Obrigatória de Execução
1. **Pré-check e Backup:** validar espaço em disco, executar `pg_dump -Fc -h 127.0.0.1 -p 5438` cifrado com checksum SHA-256 fora do Git e registrar snapshot das credenciais atuais no cofre para rollback imediato.
2. **Pausa da Janela:** colocar serviços consumidores do Financial Core `:5438` em modo de manutenção e parar workers/crons.
3. **Rotação no Banco (`scram-sha-256`):** gerar segredos únicos de >= 32 bytes no KeyHybrid e aplicar `ALTER ROLE cz_fc_<role> WITH PASSWORD '...'` para cada uma das 7 roles.
4. **Atualização de Configuração e Restart:** atualizar `DATABASE_URL` e variáveis `CZ_FC_*` dos consumidores via `kh`/ambiente seguro e reiniciar os serviços em ordem (`migrator` check -> `runtime`/`core-zero` -> `game-engine` -> `reconciler`/`monitor`).
5. **Validação:** confirmar `/readyz = 200`, testar conexão positiva das 7 roles com novas senhas e confirmar rejeição (`SQLSTATE 28P01`) das senhas anteriores; verificar `pg_stat_activity`.
6. **Rollback Controlado:** se falhar após janela máxima definida, executar `ALTER ROLE ...` com as senhas de contingência do cofre, reverter variáveis no gestor de segredos e validar `/readyz = 200` sem perda de transações.

> Procedimento já comprovado em drill descartável (`127.0.0.1:15680`, `7/7` roles rotacionadas, `7/7` antigas rejeitadas, rollback concluído com `/readyz = 200`).
