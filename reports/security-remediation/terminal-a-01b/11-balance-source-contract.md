# 11 — Inventário das Fontes de Saldo, Contrato Canônico e Integridade do Catálogo

- **Achados cobertos:** `AUDIT-A-HIGH-008` (`PARTIALLY_FIXED`), `AUDIT-A-CRIT-008` (`CONTAINED`), `AUDIT-A-HIGH-009` (`CONTAINED`).

## 1. Matriz das 5 Fontes de Saldo Identificadas

| # | Origem / Serviço | Arquivo Principal | Unidade / Persistência | Confiabilidade Contábil | Situação Atual |
| --- | --- | --- | --- | --- | --- |
| 1 | Financial Core (`PG 17`) | `services/financial-core/internal/ledger/*` | `FCRED` (integer minor) persistido com RLS e ledger append-only | **Autêntica / Autoritativa** | Preservar como única fonte de verdade |
| 2 | Backoffice PAM SQLite | `apps/backoffice/src/db/schema.ts:125-159` | `VCR` em `virtual_wallets` / `ledger_entries` locais | Auxiliar local (`PAM`) | Ainda separado do PostgreSQL FCRED |
| 3 | Stake-RGS Engine | `apps/player/src/lib/server/stake-rgs-engine.ts` | RAM efêmera escopada por `ownerScope` (`auth` exigida) | Não persistente (demo sintética) | Isolada por ator e autenticada (`47c2aea5`) |
| 4 | Demos Browser (`sessionStorage`) | `apps/player/src/lib/client/session-bankroll.ts` | Client RAM / `sessionStorage` | **Não confiável** (`DEMO_CLIENT_UNTRUSTED`) | Proibido por contrato de promover a saldo real |
| 5 | `services/pgsoft-h5` (MySQL float) | Removido (`320b5df4..b031728b`) | N/A | N/A (eliminada) | **Removida do repositório ativo** |

## 2. Contrato Canônico de Leitura Entregue ao Terminal B (`24133605`)

- Criado em `apps/player/src/lib/contracts/balance-read-contract.ts` (+ teste `security-balance-contract.test.ts`):
  - `CanonicalBalanceReadSchema`: exige `syntheticOnly: true`, `realMoneyActive: false`, `currency: "FCRED" | "VCR"`, `state: "OK" | "LOADING" | "UNAVAILABLE" | "ERROR"`, `ownerId`, `availableMinor`, `reservedMinor`.
  - `assertAuthoritativeBalanceSource`: rejeita explicitamente `DEMO_CLIENT_UNTRUSTED` e payloads com `authoritative !== true`.
  - `assertBalanceOwner`: valida posse exata do `actorId`.

## 3. Integridade do Catálogo e Isolamento de Jogos (`24133605`, `00865dcc`)

- **Arcade Crash (`AUDIT-A-CRIT-008 = CONTAINED`):** ações `crash_start` e `crash_settle` em `/api/play/arcade` e `arcade-round-engine.ts` retornam HTTP `410 ARCADE_CRASH_ISOLATED`. Campo `cashedOutAtX100` removido (`00865dcc`).
- **Configuração de Risco (`AUDIT-A-HIGH-009 = CONTAINED`):** `updateGameRiskConfig` e `resetAdminRiskStats` em `apps/player/src/lib/server/admin-risk-store.ts:496-500` bloqueados fora de `NODE_ENV=test` (`RISK_CONFIG_IMMUTABLE_OUTSIDE_TEST`); telemetria local ainda grava `/tmp/core-zero-admin-risk-v1.json` (`0600`).
- **Catálogo Somente Leitura (`GET /api/catalog/integrity`):** autenticado, `cache-control: no-store`, retorna 6 jogos com `math_version`, `provenance: "CORE_ZERO_ENGINE_V1"`, `immutable: true`, `spec_digest`, `manifest_sha256` determinístico, `crash_arcade_status: "ISOLATED_410"` e `pgsoft_h5_status: "REMOVED_410"`. Nenhum ajuste por usuário implementado.
