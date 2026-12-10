# 05 — Inventário de Credenciais Históricas e Plano de Rotação PG

## 1. Inventário Histórico `gitleaks git` (Zero Valores Impressos, Sem Reescrita de Histórico)

- **Total de achados no histórico Git (`2.470` commits):** **`125`** (`83` fingerprints únicos e `42` ocorrências duplicadas em commits distintos). Regras: `generic-api-key` (`121`) e `private-key` (`4`).
- **Classificação por origem:**
  - `72` ocorrências em **`services/pgsoft-h5/`** (serviço legado removido e bloqueado; inclui `server.key` e bundles terceiros minificados).
  - `49` ocorrências em **fixtures, testes e documentos de pesquisa** (`token_test.go`, `hardened_auth_integration_test.go`, `catalog-fixtures/`).
  - `4` ocorrências em **labs locais removidos** (`labs/t05-external-game-lab/public/games/fortune-tiger/scenes.mjs:59` e `consumer-lab/src/constants.ts:124`).
  - **Credenciais externas confirmadas válidas:** **`0`**. Working tree atual: **`0`** segredos novos (`gitleaks` diff `45dca8e6..HEAD` = `0`).

## 2. Procedimento Verificável de Rotação PostgreSQL (Alvo Futuro: `:5438`)

1. **Consumidores:** `cz_fc_runtime`, `cz_fc_migrator`, `cz_fc_backup`, `cz_fc_readonly`, `cz_fc_auditor`, `cz_fc_reconciler`, `cz_fc_monitor`.
2. **Ordem:** janela de manutenção -> `pg_dump -Fc` pré-rotação -> gerar novas senhas no gestor de segredos -> `ALTER ROLE <role> WITH PASSWORD ...` -> atualizar variáveis `DATABASE_URL` / `CZ_FC_*` -> reiniciar serviços -> validar `/readyz` e rejeição (`28P01`) da senha antiga.
3. **Rollback:** manter snapshot de referência no cofre até validação completa; em falha, restaurar senhas anteriores com `ALTER ROLE` e reverter o segredo dos serviços sem perda de dados.

## 3. Drill Executado em Instância Descartável (`127.0.0.1:15680` — `:5438` Intacto)

- Backup pré-rotação em `/tmp` concluído; `7/7` roles `cz_fc_*` rotacionadas; `7/7` logins validados com novas senhas; `7/7` credenciais antigas rejeitadas; `7/7` revertidas em rollback controlado; `GET http://127.0.0.1:18680/readyz` retornou **`200`**.
