# 08 — Inventário Diagnóstico das Cinco Fontes de Saldo (Onda 0H)

- **Achado:** `AUDIT-A-HIGH-008` (`P0_DIAGNOSTIC` -> `PARTIALLY_FIXED` na contenção de vínculo; consolidação financeira adiada conforme regra de governança).
- **Diretriz cumprida:** nenhuma migração financeira ou operação com dinheiro real executada nesta fase.

## 1. Matriz Completa das 5 Fontes Divergentes

| # | Origem | Serviço | Arquivo | Endpoint | Persistência | Contexto de Utilização | Identidade Associada | Confiabilidade | Divergência Observada |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Financial Core PG (`FCRED`)** | `services/financial-core` (`:8080`) | `services/financial-core/internal/ledger/service.go` | `/v1/wallets/*`, `/v1/reservations/*` | PostgreSQL 17 (`FORCE RLS`, double-entry `int64`) | Ledger contábil oficial e reservas/capturas de apostas | `owner_id` (`player:<id>` / `system:house`) + ator explícito | **Alta** (fonte oficial; reservas blindadas em `64eb56ca` e RLS em `c28c7b3d`) | Único motor double-entry real; não é sincronizado automaticamente com `VCR`, RAM ou `sessionStorage` |
| 2 | **Backoffice PAM (`VCR`)** | `apps/backoffice` (`:3000`) | `apps/backoffice/src/db/schema.ts:125-136`, `credentials-service.ts:126-132` | `/api/v1/pam/wallet`, `/api/v1/admin/wallets` | SQLite local (`igaming-core-pam.db`) | Carteira virtual do PAM com `500 VCR` no cadastro | `user_id` PAM (`users.id`) | **Média** (isolado em SQLite local, sem reconciliação automática bidirecional com PG `:5438`) | Moeda `VCR` separada do `FCRED` do Financial Core |
| 3 | **Stake-RGS em Memória** | `apps/player` (`:3002`) | `apps/player/src/lib/server/stake-rgs-engine.ts:53` | `/api/stake-rgs/[game]/[...endpoint]` | `Map<string, StakeSession>` em RAM Node.js | Motor experimental RGS em memória | `access.actor.id` (`ownerScope` vinculado em `47c2aea5`) | **Baixa** (volátil; zera ao reiniciar processo Node) | Estado efêmero independente do PAM e do Financial Core |
| 4 | **Browser `/demos/*`** | Browser (`apps/player`) | `apps/player/src/lib/client/session-bankroll.ts:12,32` | Nenhum (client-only) | `window.sessionStorage` | Saldo puramente visual/didático de demonstrações | Sessão local do navegador (sem autoridade server-side) | **Nula** (editável via DevTools; exclusivamente UI demo) | Jamais deve ser exibido ou aceito como registro contábil |
| 5 | **PGSoft Clone MySQL** | `services/pgsoft-h5` | `services/pgsoft-h5/apidb.sql:33` | `/api/pg/launch` (`410`) + rotas quarentenadas | MySQL `float` sem double-entry | Serviço legado de terceiros em quarentena (`c9384c0d`) | Inativa | **Desativada** (quarentena permanente; aceita aposta negativa no legado) | Totalmente fora do runtime nesta remediação |

## 2. Plano de Isolamento e Unificação Futura

1. Promover `services/financial-core` (PostgreSQL 17 `FCRED`) como **única fonte autoritativa** para qualquer saldo autenticado exibido ao jogador e auditado no Backoffice.
2. Rotular explicitamente na UI (`Modo Demo Local — Créditos Fictícios`) qualquer fluxo que leia `session-bankroll.ts` e impedir que o backend aceite valores originados de `sessionStorage`.
3. Aposentar o `Map` em RAM de `stake-rgs-engine.ts` e a tabela paralela `virtual_wallets` (`VCR`) após integração controlada em PR futuro aprovado com ADR contábil.
