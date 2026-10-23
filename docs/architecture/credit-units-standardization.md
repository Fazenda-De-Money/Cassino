# Proposta de Padronização de Créditos Experimentais (`FCRED`, `FCT`, `VCR`, `PTS`)

**Autor:** Terminal 4 (`Payment Simulator & Security Hardening`)
**Status:** Proposta formal para aprovação integrada entre Terminais 1, 2, 3 e 4 (nenhum valor histórico foi convertido ou alterado)

---

## 1. Diagnóstico das Unidades Encontradas no Repositório

| Código | Onde Aparece | Natureza Real | Risco Identificado |
| --- | --- | --- | --- |
| **`FCRED`** | `core-zero-financial-core/api/openapi.yaml`, `docs/research/01-financial-core.md`, `docs/research/02-game-engine.md`, `apps/backoffice/src/lib/financial-core/` | **Crédito financeiro fictício canônico** no ledger *double-entry* `int64` (`BIGINT`) | Fonte oficial no Financial Core (SSoT). |
| **`FCT`** | `src/db/schema.sql`, `src/payments/*`, `src/core/ledger.ts`, `src/webhooks/processor.ts` | **Crédito financeiro fictício** — convenção independente criada na Missão 04 para o simulador/SQLite | Semântica equivalente ao `FCRED` (minor units inteiros), porém código divergente exigia tradução na integração. |
| **`VCR`** | `docs/research/03-player-management.md`, contratos PAM/Backoffice (`Terminal 3`) | **Crédito virtual fictício** — convenção de carteira PAM | Mesma classe semântica que `FCRED`/`FCT`, mas rótulo distinto entre PAM e Financial Core. |
| **`VCRED`** | `docs/research/02-game-engine.md:3` | **Alias documental legado** | Texto residual da Missão 02; o código Go usa `FCRED`. |
| **`PTS`** | `docs/research/03-player-management.md:66`, `reward_wallets` (`Terminal 3`) | **Ponto de recompensa não financeiro** | **Proibido misturar com créditos do ledger** (`403 REWARDS_NON_CONVERTIBLE`). |

---

## 2. Regras Inegociáveis da Padronização

1. **Zero conversão automática retroativa:** registros históricos em SQLite (`FCT`), PAM (`VCR`) ou PostgreSQL (`FCRED`) permanecem imutáveis como originalmente gravados.
2. **Separação estrita entre créditos de ledger e `PTS`:** pontos de recompensa (`PTS`) jamais entram em `payment_operations`, `ledger_transactions` ou chamadas `/v1/grants` do Financial Core.
3. **Zero dinheiro real:** códigos fiduciários ou cripto (`BRL`, `USD`, `EUR`, `GBP`, `USDT`, `USDC`, `BTC`, `ETH`) são rejeitados explicitamente na fronteira (`src/payments/credit-unit.ts`).
4. **Representação exclusiva em inteiros (`int64` / `SafeInteger`):** nenhum ponto flutuante em saldos, webhooks ou reconciliação.

---

## 3. Contrato Canônico Proposto para Aprovação Integrada

- **Unidade canônica de liquidação entre serviços:** **`FCRED`** (adotada pelo Financial Core — Terminal 1 — em `api/openapi.yaml`).
- **Camada de compatibilidade explícita (sem alteração histórica):**
  - Registros locais do Payment Simulator preservam `currency = 'FCT'` nos campos legados de `payment_operations`, enquanto o adaptador `HttpFinancialCoreAdapter` envia e valida `currency = 'FCRED'` ao se comunicar com o Financial Core via `resolveFinancialCoreCurrency(...)`, registrando o identificador externo em `financial_core_wallet_id` e `financial_core_tx_id`.
  - Migração futura de exibição (`FCT`/`VCR` -> `FCRED`) em novos payloads de API só ocorrerá após assinatura conjunta dos Terminais 1, 2, 3 e 4, sem reescrever tabelas históricas append-only.
