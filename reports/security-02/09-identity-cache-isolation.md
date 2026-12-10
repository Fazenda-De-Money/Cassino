# 09 — Isolamento de Cache e Identidade (`React Query` + HTTP `no-store`)

## 1. Mecanismo Auditado e Gaps Corrigidos

1. **Chaves React Query no Player (`apps/player/src/lib/auth/session-query.ts`):**
   - Contrato centralizado `AUTH_QUERY_KEYS` e `resetIdentitySession(queryClient)`.
   - Gap detectado e corrigido (`6f174a20`): `resetIdentitySession` limpava `["wallet"]` e `["pam"]`, mas mantinha em memória a chave `["history"]` usada por `HistorySection.tsx:109` (`["history", cursor]`). Adicionado `queryClient.removeQueries({ queryKey: ["history"] })` no método antes da revalidação.
2. **Proteção anti-cache HTTP (`6f174a20` + `0faae93a`):**
   - `Cache-Control: no-store` garantido nas respostas individuais de `/api/auth/me`, `/api/wallet`, `/api/history`, `/api/rounds/[id]/player-view`, `/api/simulations`, `/api/simulations/[id]`, `/api/verify`, `forwardToPam` (`pam-proxy.ts:242`) e centralizado em `apps/player/next.config.ts` (`/api/:path*`) e `apps/backoffice/next.config.ts` (`/api/v1/:path*`).
3. **Fonte autoritativa de saldo:**
   - Validado no código (`wallet-service.ts`) e no Playwright (`E2E-WALLET-DEMO`) que `localStorage` não armazena saldos nem registros contábeis do ledger; todas as leituras passam pelo BFF Player → PAM → Financial Core PostgreSQL, rotuladas como créditos demonstrativos `FCRED`.
   - Nota `LOW` preservada intencionalmente: `apps/player/src/app/wallet/page.tsx:37-41` mantém `useQuery` disparado para tratar `401` explicitamente como `EmptyState` de login; comportamento auditado como seguro.

## 2. Provas Executadas no `CODE_HEAD = 0faae93a`
- **Unitário (`security-endpoints-minimization.test.ts`):** confirma remoção simultânea das 3 chaves (`["wallet"]`, `["pam"]`, `["history"]`) em `resetIdentitySession`.
- **Playwright E2E (`:19302`):**
  - `E2E-LOGIN-B`: login conta sintética Unicode -> `/api/auth/me = 200` com identidade correta.
  - `E2E-WALLET-DEMO`: `/wallet` exibe FCRED demonstrativo e zero chaves de saldo/ledger em `localStorage`.
  - `E2E-LOGOUT-B`: logout via CSRF invalida sessão (`401` imediato em `/api/auth/me`).
  - `E2E-IDENTITY-SWITCH`: login subsequente como `player.alpha@lab.igaming.test` exibe exclusivamente `usr_player_alpha` sem qualquer dado residual da conta anterior.
- **HTTP BOLA (`WAL-02`):** conta A consultando `?userId=<id_B>` em `/api/wallet` recebe `403 BOLA_DENIED`.
