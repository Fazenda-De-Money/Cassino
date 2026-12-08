# Auditoria Final do Financial Core NextGen (`09A + 09A.1`)

- **Veredicto Geral**: `APPROVED_WITH_LIMITATIONS` (zero defeitos P0/P1 abertos no runtime financeiro; limitações explicitadas na Seção 3).
- **Isolamento do Runtime Estável**: `:8080` / PG `:5432` / Redis `:6379` preservados intactos; todos os testes e cargas rodaram exclusivamente em portas experimentais (`:8180`, `:8182`) ou instâncias efêmeras do `testutil`.

## 1. Bateria de Testes, Fuzzing, Linearizabilidade e Contrato

| Verificação | Comando / Escopo | Resultado Observado |
| --- | --- | --- |
| Análise estática Go | `mise exec -- go vet ./...` | Exit `0` (zero alertas). |
| Suíte completa com detector de corrida | `mise exec -- go test -race -count=1 ./...` | Exit `0` — `internal/api` (`8.577s`), `internal/auth` (`1.016s`), `internal/domain` (`1.022s`), `internal/ledger` (`30.603s`), `internal/telemetry` (`1.021s`). |
| Fuzzing contábil, hash, JWT e HTTP | `FuzzValidateBalancedEntries` (`694007` execs), `FuzzCanonicalRequestHash` (`679182` execs), `FuzzVerifyToken` (`380695` execs), `FuzzHTTPTransferPayload` (`41248` execs) | `4/4` PASS (`0` panics/falhas). |
| Linearizabilidade & goroutines | `porcupine.CheckOperations` (default e `HotLaneBatcher`) + `goleak.VerifyNone` | PASS (`6.158s`), `0` goroutines vazadas após `svc.Close` e `RunReconciliation = PASSED`. |
| Outbox 3 etapas & fencing | `TestOutboxClaimPublishMark` | PASS (`5.089s`), `0` transações abertas em `pg_stat_activity` durante `Publish`, recuperação após lease expirado e DLQ verificados. |
| Chaos TCP PG/Redis | `scripts/nextgen/chaos-toxiproxy.sh` (`TestChaosResilience_TCPFaultInjection`) | PASS (`3.236s`), Redis fail-open + `/readyz=degraded`, latência PG, queda+retry idempotente e reconciliação `PASSED`. |
| Contrato OpenAPI 3.1 (Schemathesis) | `./scripts/nextgen/contract-qa.sh` (`127.0.0.1:8182`, Seed `42`) | Exit `0`: `21/21` operações testadas, `1139/1139` casos gerados aprovados, `18/18` Stateful, `0` `5xx`/`ST101`/`ST103`/`ST201` (`2` warnings de dados de seed em rotas parametrizadas). |

## 2. Varreduras SAST e Dependências

| Ferramenta | Escopo | Resultado Observado | Classificação / Notas |
| --- | --- | --- | --- |
| **Semgrep OSS** | `p/golang`, `p/security-audit`, `p/owasp-top-ten` (`170` regras, `119` arquivos trackeados) | Exit `0`, **`0` findings**. | Sem achados. |
| **`govulncheck`** | `./...` (análise por símbolos chamados) | Exit `0`, **`0` vulnerabilidades no código** (`1` vulnerabilidade em módulo requerido não chamada pelos símbolos do projeto). | Monitorar atualização de dependências em manutenção futura. |
| **`gosec`** | `github.com/securego/gosec/v2` (`33` arquivos, `10095` linhas) | Exit `1`, `18` achados estruturais (`0` Nosec), detalhados abaixo. | Nenhum segredo hardcoded nem SQL injection; apenas conversões `G115` e utilitários locais (`G204`/`G301`/`G302`/`G304`/`G306`). |

### Detalhamento Honestamente Auditado do `gosec` (`18` achados)

1. `internal/ledger/tx.go:36` (`G115`): conversão `int64(v % uint64(max))` — limitada matematicamente a `[0, max-1]` (`max > 1`). False positive estrutural; mantida sem supressão.
2. `internal/ledger/tx.go:218` (`G115`): `int32(statusCode)` — chamadores internos enviam códigos HTTP `200`/`201`.
3. `internal/ledger/service.go:1359` (`G115`): `int32(len(items)) > limit` — `limit <= 200`, slice limitado a `limit+1`.
4. `internal/ledger/reconciliation.go:165` (`G115`): `int32(len(discrepancies))`.
5. `internal/testutil/env.go` (`G204` linhas 118, 142, 147, 151, 167; `G304` 131; `G302` 131; `G301` 114, 164): código exclusivo de harness de teste local que dispara `initdb`/`pg_ctl`/`createdb`/`redis-server` em diretório temporário isolado.
6. `cmd/profile/main.go` (`G301` 66; `G306` 137; `G304` 275) e `cmd/batchbench/main.go` (`G301` 150; `G306` 157): ferramentas CLI de benchmark local criando diretórios `0755` e relatórios `0644` no workspace.

## 3. Limitações Residuais Conhecidas (`APPROVED_WITH_LIMITATIONS`)

1. **Autenticação JWT `HS256` simétrica:** rotação zero-downtime via `kid` (`CORE_ZERO_TOKEN_KEYS`) foi implementada, porém a transição final para verificação assimétrica `EdDSA` depende de coordenação com o PAM / Terminal 4 (documentada em [ADR-0002](../adr/0002-service-auth-and-eddsa-migration.md)).
2. **CodeQL CLI:** não executado localmente por ausência do binário CodeQL nesta estação.
3. **Schemathesis com seed externa:** os `2` warnings do Schemathesis decorrem de endpoints com IDs UUID gerados sem massa prévia cadastrada via configuração externa (`POST /v1/transfers` e rotas `/v1/reservations/{id}`), embora todos os `1139` casos executados tenham respeitado o contrato sem erro `5xx` nem `ST201`.
4. **`gosec` em CLI/testutil:** mantidos os apontamentos não bloqueantes de permissões `0755`/`0644` e `G115` acima sem suprimir alertas `#nosec`.
