# Auditoria da Pesquisa — Missão 07C (`CORE_ZERO` Terminal 1)

Revisão independente de segurança, licenças, proveniência, dependências, isolamento operacional e integridade técnica conforme Seção 18 da Missão 07C.

## 1. Segurança dos Experimentos & SAST (Semgrep / CodeQL)

- **`core-zero-research/experiments/`**:
  - Varredura inicial com `uvx --from semgrep semgrep scan --config p/golang --config p/security-audit --config p/owasp-top-ten` detectou 1 alerta (`python.lang.security.audit.dynamic-urllib-use-detected` em `chaos-contract-qa/run_poc2.py:35`).
  - **Correção aplicada**: substituição de `urllib.request.urlopen` por `http.client.HTTPConnection` com validação explícita de esquema `http` e host estrito `127.0.0.1` (`run_poc2.py:30-50`).
  - **Revarredura final**: `254` regras em `9` arquivos -> **`0 findings` (`0` blocking)**.
- **`core-zero-financial-core-wt-07c/`**:
  - Varredura `p/golang`, `p/security-audit`, `p/owasp-top-ten`, `p/docker`: `173` regras em `94` arquivos -> **`0 findings` (`0` blocking)**.
- **CodeQL CLI**: indisponível localmente nesta estação Linux Mint (mantido como limitação explícita, com cobertura delegada ao CI `.github/workflows/security-audit.yml` e aos packs estudados em `upstream/security/codeql`).
- **Ressalva obrigatória**: a ausência de alertas nos scanners não torna nenhum projeto externo seguro para uso em produção; diversos repositórios analisados possuem vulnerabilidades ou falhas graves identificadas na leitura manual (ex.: `The_Eye_in_the_Sky` aceitando resultado do cliente e executando `deleteMany` em `LedgerEntry`, `casino-project` com dupla escrita em `Wallet`).

## 2. Licenças, Proveniência e Dependências

- **Zero cópia de código terceiro no `CORE_ZERO`**: nenhuma linha de código externo foi copiada para `/home/curto-circuito/Documentos/DEV/core-zero-financial-core` ou `core-zero-financial-core-wt-07c`.
- **Nuances críticas identificadas na inspeção real**:
  - **Copyleft Forte / Misto**: `openora` (`AGPL-3.0-only` / comercial), `stake-dev-tool` (raiz/`crates/lgs` `MIT`, mas `crates/server` e `web/` são `AGPL-3.0-only`), `k6` (`AGPL-3.0` — usado apenas como CLI externa).
  - **Source-Available / Restritas**: `ory/kratos` (`Apache-2.0` no core, porém SCIM/SAML/SSO org sob `Ory Enterprise License`), `wannabexaker/The_Eye_in_the_Sky` (`Free Personal Use License` proíbe uso comercial/produto), `github/codeql` (queries `MIT`, CLI binária sob licença separada).
  - **Sem `LICENSE` na raiz (`All Rights Reserved`)**: `csimms3/steak`, `dotcodotadit/casino-project`, `aszender/Payflow`, `ivanesterenkko/async-payment-processor` — tratados exclusivamente como observação conceitual.
  - **Permissivas com `NOTICE`**: `andreivorobiev/virtual-casino-simulator` e `juspay/hyperswitch` (`Apache-2.0` + `NOTICE`).
- **Proveniência das PoCs em `core-zero-research/experiments/`**:
  - PoC 1 (`hot-wallet-microbatch`): implementação Go clean-room usando exclusivamente `pgx/v5 v5.13.0` e `google/uuid v1.6.0` sobre schema próprio do `CORE_ZERO`. Zero alteração em `core-zero-financial-core/go.mod`.
  - PoC 2 (`chaos-contract-qa`): compilação isolada de `Shopify/toxiproxy` (`MIT`, binário em `experiments/chaos-contract-qa/bin/toxiproxy-server`) + `uvx schemathesis` (`MIT`).
  - PoC 3 (`standard-webhooks-inbox`): implementação Go stdlib clean-room seguindo especificação aberta **Standard Webhooks**.

## 3. Isolamento Operacional & Runtime Ativo

- Todos os 35 clones residem exclusivamente em `/home/curto-circuito/Documentos/DEV/core-zero-research/upstream/`, clonados com `core.hooksPath=/dev/null` e sem execução automática de scripts externos.
- Verificação `find ... -name ".git"` confirmou **0** repositórios aninhados nas worktrees do `CORE_ZERO`.
- PoCs 1 e 2 utilizaram bancos PostgreSQL 17 e Redis 8 efêmeros em `/tmp` com portas loopback aleatórias encerrados e removidos após execução.
- Worktree principal (`core-zero-financial-core`), banco `corezero` (`127.0.0.1:5432`), Redis (`127.0.0.1:6379`) e API (`http://127.0.0.1:8080`, `PID 291833`) permaneceram ativos, saudáveis e inalterados durante toda a missão.

## 4. Integridade Cruzada dos Relatórios

- Todos os achados citam caminhos, SHAs e símbolos reais observados em disco ou em saídas de execução.
- Durante a revisão cruzada do Grupo B, corrigiu-se contra o código vivo do `CORE_ZERO` que `migrations/000001_financial_core_schema.up.sql:263` já implementa `trg_ledger_tx_balanced_on_tx DEFERRABLE INITIALLY DEFERRED` — preservando precisão factual na Matriz Competitiva e no plano do Terminal 1.
- Trechos de repositórios grandes não lidos integralmente permanecem explicitamente marcados como `NOT_INSPECTED`.
