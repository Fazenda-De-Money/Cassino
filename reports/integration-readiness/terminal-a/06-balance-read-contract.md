# 06 — Contrato Definitivo de Leitura de Saldo & Cinco Fontes (`AUDIT-A-HIGH-008`)

Baseado em `reports/security-remediation/terminal-a/08-balance-source-inventory.md`, `apps/player/src/lib/contracts/balance-read-contract.ts`, `apps/player/src/lib/server/wallet-service.ts` e `apps/player/src/components/layout/canonical/wallet.ts`.

## 1. Fonte Autoritativa vs Fontes Isoladas

| Fonte | Origem / Storage | Moeda / Precisão | Uso Permitido no Frontend | Situação |
| --- | --- | --- | --- | --- |
| **Financial Core (`FINANCIAL_CORE_PG`)** | PostgreSQL 17 `wallets` / `ledger_entries` via BFF `/api/wallet` -> PAM -> FC | `FCRED` (inteiros minor units `>= 0`) | **Única fonte autoritativa** de carteira demonstrativa (`syntheticOnly: true`, `realMoneyActive: false`) | **AUTORIZADA** |
| PAM SQLite (`PAM_SQLITE_VIRTUAL_VCR`) | `apps/backoffice/src/db/schema.ts:125-159` (`virtual_wallets`) | `VCR` (inteiros `>= 0`) | Uso interno Backoffice PAM; **não** misturar com `FCRED` sem unificação futura | **ISOLADA** |
| Stake-RGS (`STAKE_RGS_MEMORY_EPHEMERAL`) | RAM do processo Next.js (`stake-rgs-engine.ts`), `ownerScope` por ator | Inteiros em memória | Sessões demonstrativas Stake-RGS pós-login | **ISOLADA** (não contábil) |
| Browser Demos (`DEMO_CLIENT_UNTRUSTED`) | `sessionStorage` (`session-bankroll.ts`) / estado React | Efêmero local | Simulação local visual apenas (`assertAuthoritativeBalanceSource` **lança erro** se promovida) | **PROIBIDA como saldo real/autoritativo** |
| `pgsoft-h5` MySQL float | Removida nos commits `320b5df4..b031728b` | N/A | Nenhuma | **ELIMINADA** |

## 2. Contrato de Leitura (`CanonicalBalanceReadSchema` + `GET /api/wallet`)

- **Identidade & Autorização (`wallet-service.ts`):** `requireAuthenticatedPlayer(req, { requestedOwnerId })` verifica posse estrita (`BOLA_DENIED` HTTP `403` caso `fc.wallet.owner_id !== auth.actor.id`); erro `401` sem sessão válida.
- **Redação segura (`Cassino-frontend-02 @ f138538f`):** `sanitizeUpstreamWalletDetail` em `wallet-service.ts:73-91` mascara detalhes internos (`TOKEN_SECRET`, `127.0.0.1`, portas, `SQL`) devolvendo mensagem genérica + `correlationId`.
- **Estados explícitos obrigatórios:** `OK` (`availableMinor`, `reservedMinor` inteiros `>= 0`), `LOADING`, `UNAVAILABLE` (`401`/`403` ou carteira não provisionada) e `ERROR` (`errorCode`, `availableMinor: null`, sem mostrar saldo fictício `0` como se fosse confirmado).
- **Cache:** `Cache-Control: no-store` na camada server/BFF; no React Query (`wallet.ts:21-28`), `queryKey: ["wallet"]`, `staleTime: 15_000`, `retry: false` — **obrigatório invalidar `["wallet"]` em login/logout** junto a `AUTH_QUERY_KEYS`. Preferência visual `localStorage["eb:wallet:hidden"]` controla apenas ocultação de máscara (`***`), nunca valores numéricos.
